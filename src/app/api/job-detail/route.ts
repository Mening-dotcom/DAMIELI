// GET /api/job-detail?url=... — trae la descripción completa de un job de las
// APIs PÚBLICAS del ATS (Greenhouse/Lever/Ashby). GRATIS: cero IA. Existe
// porque el harvest del pool es title-only y "Create CV" necesita el texto.
import { NextRequest, NextResponse } from 'next/server'
import { getUserIdFromRequest } from '@/lib/auth'
import { rateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'

function decodeEntities(s: string): string {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
}
function stripHtml(s: string): string {
  return decodeEntities(s).replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>(\s*)/gi, '\n').replace(/<\/(p|div|li|h[1-6]|ul|ol)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
}
const UA = { 'User-Agent': 'DAMIELI personal job-search tool' }

export async function GET(req: NextRequest) {
  if (!getUserIdFromRequest(req)) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })
  const limit = rateLimit(req, { windowMs: 60_000, max: 30 })
  if (!limit.allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  const raw = req.nextUrl.searchParams.get('url') || ''
  let u: URL
  try { u = new URL(raw) } catch { return NextResponse.json({ error: 'Invalid URL' }, { status: 400 }) }
  if (u.protocol !== 'https:' || raw.length > 500) return NextResponse.json({ error: 'Invalid URL' }, { status: 400 })
  const parts = u.pathname.split('/').filter(Boolean).map(decodeURIComponent)

  try {
    if (u.hostname === 'job-boards.greenhouse.io' || u.hostname === 'boards.greenhouse.io') {
      const slug = parts[0]
      const id = parts[parts.indexOf('jobs') + 1] || parts[parts.length - 1]
      if (!slug || !/^\d+$/.test(id || '')) return NextResponse.json({ error: 'Unrecognized Greenhouse URL' }, { status: 400 })
      const r = await fetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs/${id}`, { headers: UA, cache: 'no-store' })
      if (!r.ok) return NextResponse.json({ error: `Greenhouse ${r.status}` }, { status: 502 })
      const j = await r.json()
      return NextResponse.json({ title: j.title || '', company: slug, description: stripHtml(String(j.content || '')).slice(0, 12000) })
    }
    if (u.hostname === 'jobs.lever.co') {
      const [slug, id] = parts
      if (!slug || !id) return NextResponse.json({ error: 'Unrecognized Lever URL' }, { status: 400 })
      const r = await fetch(`https://api.lever.co/v0/postings/${encodeURIComponent(slug)}/${encodeURIComponent(id)}`, { headers: UA, cache: 'no-store' })
      if (!r.ok) return NextResponse.json({ error: `Lever ${r.status}` }, { status: 502 })
      const j = await r.json()
      const desc = j.descriptionPlain || stripHtml(String(j.description || ''))
      const lists = Array.isArray(j.lists) ? j.lists.map((l: { text?: string; content?: string }) => `${l.text || ''}\n${stripHtml(String(l.content || ''))}`).join('\n\n') : ''
      return NextResponse.json({ title: j.text || '', company: slug, description: `${desc}\n\n${lists}`.trim().slice(0, 12000) })
    }
    if (u.hostname === 'jobs.ashbyhq.com') {
      const org = parts[0]
      const id = parts[1]
      if (!org || !id) return NextResponse.json({ error: 'Unrecognized Ashby URL' }, { status: 400 })
      const r = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(org)}?includeCompensation=false`, { headers: UA, cache: 'no-store' })
      if (!r.ok) return NextResponse.json({ error: `Ashby ${r.status}` }, { status: 502 })
      const j = await r.json()
      const job = (Array.isArray(j.jobs) ? j.jobs : []).find((x: { id?: string; jobUrl?: string }) => x.id === id || String(x.jobUrl || '').includes(id))
      if (!job) return NextResponse.json({ error: 'Job not found on board' }, { status: 404 })
      return NextResponse.json({ title: job.title || '', company: org, description: stripHtml(String(job.descriptionHtml || '')).slice(0, 12000) })
    }
    return NextResponse.json({ error: 'Unsupported platform — use the Fetch button instead' }, { status: 400 })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'fetch failed' }, { status: 502 })
  }
}
