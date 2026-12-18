import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { rateLimit } from '@/lib/rate-limit'
import { checkDailyCap } from '@/lib/usage'

export const runtime = 'nodejs'
export const maxDuration = 60

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 3 })

// Work-auth requirements usually sit at the END of a posting. Sending only the
// head of the text made the eligibility judge miss "must reside in X" — so the
// excerpt is head + tail when the description is long.
function excerpt(desc: string): string {
  const d = desc.replace(/\s+/g, ' ').trim()
  if (d.length <= 500) return d
  return d.slice(0, 300) + ' … ' + d.slice(-180)
}

// POST /api/match  { profileText, jobs: [{title, company, description}] }
// Semantic fit scoring in ONE batched Claude call. Scores by TRANSFERABLE fit,
// not keyword overlap — the whole point is that fit is deeper than exact words.
export async function POST(req: NextRequest) {
  const limit = rateLimit(req, { windowMs: 60_000, max: 60 }) // one click fires up to 40 small parallel batches + finals
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded. Try again later.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfter || 60) } })
  }
  // Cost protection: each batch is a Claude call. ~150/day covers 3 full
  // matches for a signed-in user; anonymous visitors get a taste (30).
  const cap = await checkDailyCap(req, 'match', 150, 30)
  if (!cap.allowed) return NextResponse.json({ success: false, error: cap.message }, { status: 403 })
  try {
    const { profileText, jobs, finals } = await req.json()
    if (!profileText || !Array.isArray(jobs) || jobs.length === 0) {
      return NextResponse.json({ error: 'Missing profile or jobs' }, { status: 400 })
    }

    const list = jobs.slice(0, finals ? 45 : 30).map((j: any, i: number) =>
      `#${i}\nTitle: ${String(j.title || '').slice(0, 120)}\nCompany: ${String(j.company || '').slice(0, 80)}\nLocation: ${String(j.location || 'n/a').slice(0, 80)}\nDescription: ${excerpt(String(j.description || ''))}`,
    ).join('\n\n')

    // Finals round: the client pre-selected the best jobs from all batches and
    // asks for ONE consistent scale, so the final ranking is comparable.
    const finalsNote = finals ? 'FINAL RANKING ROUND: these jobs were pre-selected as the best matches. Score them against EACH OTHER on one consistent scale so the ranking is directly comparable.\n\n' : ''

    const prompt = `${finalsNote}You are an experienced recruiter helping a candidate based in COSTA RICA (Latin America). For EACH job do two things.

(1) FIT — how well the candidate fits:
- Reward TRANSFERABLE skills and adjacent experience, not exact keyword matches.
- CROSS-DOMAIN backgrounds count: healthcare/medical, finance/credit/collections, tech, and customer service experience each open their own job families — score against the RELEVANT domain.
- MULTILINGUAL is a major asset: for interpreter, bilingual-support, localization, or language-facing roles, speaking the required languages IS the core qualification — score those high.
- Consider seniority and whether they could realistically do and get this job.
Scoring: 80-100 strong, 60-79 good, 40-59 stretch, 0-39 weak.
- ANCHOR for multi-domain candidates: a job squarely INSIDE one of their experienced domains (e.g. medical billing for someone with years of healthcare collections; bilingual support for a fluent bilingual with support years) scores 75+ when requirements align. Multi-domain experience is NOT diluted — judge each job against the RELEVANT domain at full strength.
- ATTAINABILITY GATE — this OVERRIDES the anchor: count the candidate's years in the SPECIFIC function the job requires, not total career years. Years in a different domain do NOT satisfy a specific-function requirement (6 years of collections ≠ 5 years of software engineering). If the job demands N+ years of a function where the candidate has less than half of N, cap the score at 40-59 (stretch) no matter how well the domain vocabulary matches. "High match" must mean "could realistically GET HIRED", never just "understands the field".

(2) ELIGIBILITY — can this Costa-Rica-based candidate, who has NO US or EU work authorization, realistically APPLY and be HIRED? Read the ACTUAL requirements:
- "no" → the job requires US/EU/other-country work authorization, residency, citizenship, security clearance, onsite/hybrid in another country, or says "US only / must reside in X".
- "yes" → remote and open worldwide / to LATAM / "anywhere" / no country-work-authorization requirement. A timezone-overlap requirement ALONE is still "yes".
- "maybe" → genuinely unclear from the text.
Be strict: if it needs work authorization in a country the candidate isn't in, it is "no".

CANDIDATE PROFILE:
${profileText}

JOBS (each has an index #N):
${list}

Return ONLY a JSON array, no markdown, no extra text:
[{"i":0,"score":82,"reason":"Support + bilingual transfers directly","eligible":"yes","eligReason":"Remote worldwide, no visa needed"}]
"reason" ≤ 8 words. "eligible" is exactly "yes", "no", or "maybe". "eligReason" ≤ 8 words.`

    const msg = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 3500,
      messages: [{ role: 'user', content: prompt }],
    })

    const block = msg.content.find((b) => b.type === 'text')
    const raw = block && block.type === 'text' ? block.text.replace(/```json|```/g, '').trim() : '[]'
    let scores: any[] = []
    try {
      scores = JSON.parse(raw)
    } catch {
      scores = []
    }
    return NextResponse.json({ success: true, scores })
  } catch (err: unknown) {
    console.error(err)
    // Out of API credit is an owner problem, not a user error — say so plainly
    // so users know search still works and matching will return.
    const raw = err instanceof Error ? err.message : ''
    if (/credit balance|billing/i.test(raw)) {
      return NextResponse.json({ success: false, error: 'AI credits exhausted — matching is paused until the owner tops up. Job search still works.' }, { status: 503 })
    }
    const message = 'Something went wrong — please try again.'
    // Surface upstream rate limiting as a real 429 so the client can back off
    // and retry instead of treating it as a dead batch.
    const status = (err as { status?: number })?.status === 429 ? 429 : 500
    return NextResponse.json({ success: false, error: message }, { status, headers: status === 429 ? { 'Retry-After': '15' } : undefined })
  }
}
