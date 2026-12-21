// POST /api/worker/map — FASE 3 (PLAN.md): el agente manda los campos del
// formulario; Haiku los mapea contra el perfil del DUEÑO del item y devuelve
// { values, unanswered }. UNA llamada por job. La API key vive solo aquí
// (Vercel) y el presupuesto del agente se cuenta aquí: identity AGENT, 60/día.
// Regla #2 del plan: lo que el perfil no responde va a unanswered — NUNCA se inventa.
import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { checkWorkerSecret } from '@/lib/worker-auth'
import { getApplyItem, getAppState, bumpUsage } from '@/lib/db'

export const runtime = 'nodejs'
export const maxDuration = 60
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

interface FormField { id: string; kind: string; label: string; options?: string[]; required?: boolean }

const DEMOGRAPHIC = /(ethnicit|race\b|gender|veteran|disab|orientation|pronoun|hispanic|latino|lgbtq)/i

export async function POST(req: NextRequest) {
  if (!checkWorkerSecret(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: { id?: string; fields?: unknown }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }
  const id = String(body.id || '')
  if (!id || !Array.isArray(body.fields) || !body.fields.length) {
    return NextResponse.json({ error: 'id and fields[] are required' }, { status: 400 })
  }
  const fields: FormField[] = (body.fields as unknown[]).slice(0, 150).map((f) => {
    const o = f as Record<string, unknown>
    return {
      id: String(o.id || '').slice(0, 200),
      kind: String(o.kind || 'text').slice(0, 20),
      label: String(o.label || '').slice(0, 300),
      options: Array.isArray(o.options) ? (o.options as unknown[]).slice(0, 40).map((x) => String(x).slice(0, 120)) : undefined,
      required: !!o.required,
    }
  }).filter((f) => f.id)

  const item = await getApplyItem(id)
  if (!item) return NextResponse.json({ error: 'unknown id' }, { status: 404 })

  // Presupuesto del agente: techo global diario (PLAN.md 3.4).
  const budget = await bumpUsage('AGENT', 'agent', 60)
  if (!budget.allowed) return NextResponse.json({ error: 'Agent daily budget reached (60 mappings). Try tomorrow.' }, { status: 429 })

  const state = await getAppState(item.userId)
  const profile = state && typeof state === 'object' ? (state as { profile?: unknown }).profile || {} : {}
  const profileJson = JSON.stringify(profile).slice(0, 7000)

  const prompt = `You fill job application forms with a candidate's REAL profile data. Map each form field to a value.

CANDIDATE PROFILE (the ONLY source of truth):
${profileJson}

FORM FIELDS (id, kind, label, options if select/radio):
${JSON.stringify(fields)}

STRICT RULES:
1. NEVER invent data. If the profile does not contain the answer, put the field in "unanswered" with a short reason. Empty value is better than a guessed value.
2. Demographic questions (ethnicity, race, gender, veteran, disability, orientation, pronouns): if the options include something like "Prefer not to answer"/"I don't wish to answer", choose that option. Otherwise put the field in "unanswered".
3. For select/radio fields the value MUST be one of the given options, copied exactly.
4. Textareas asking "why do you want to work here" or cover-letter-like questions: put in "unanswered" (the human writes those).
5. Location/work-authorization questions: answer only from the profile (country, city, work authorization if present).
6. Keep values in the language the form uses.

Return ONLY valid JSON, no markdown fences:
{"values":{"<fieldId>":"<value>"},"unanswered":[{"id":"<fieldId>","label":"<label>","reason":"<short why>"}]}`

  try {
    const msg = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 2500,
      messages: [{ role: 'user', content: prompt }],
    })
    const text = msg.content.find((b) => b.type === 'text')
    if (!text || text.type !== 'text') return NextResponse.json({ error: 'empty model response' }, { status: 502 })
    const clean = text.text.replace(/```json|```/g, '').trim()
    let parsed: { values?: Record<string, unknown>; unanswered?: unknown[] }
    try { parsed = JSON.parse(clean) } catch { return NextResponse.json({ error: 'model returned non-JSON' }, { status: 502 }) }

    // Validación dura: solo ids conocidos, solo strings, demográficos jamás
    // con valor libre (si no era opción "prefer not", fuera).
    const known = new Map(fields.map((f) => [f.id, f]))
    const values: Record<string, string> = {}
    for (const [k, v] of Object.entries(parsed.values || {})) {
      const f = known.get(k)
      if (!f || typeof v !== 'string' || !v.trim()) continue
      const val = v.slice(0, 1500)
      if (DEMOGRAPHIC.test(f.label) && !/prefer|wish|decline|no deseo|prefiero/i.test(val)) continue
      if ((f.kind === 'select' || f.kind === 'radio') && f.options && !f.options.includes(val)) continue
      values[k] = val
    }
    const unanswered = Array.isArray(parsed.unanswered)
      ? (parsed.unanswered as unknown[]).slice(0, 60).map((u) => {
          const o = u as Record<string, unknown>
          return { id: String(o.id || '').slice(0, 200), label: String(o.label || '').slice(0, 300), reason: String(o.reason || '').slice(0, 200) }
        }).filter((u) => u.id || u.label)
      : []

    return NextResponse.json({ values, unanswered, used: budget.used })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'unknown'
    if (/credit balance|billing/i.test(msg)) return NextResponse.json({ error: 'AI credits exhausted' }, { status: 503 })
    console.error('worker/map error', msg)
    return NextResponse.json({ error: 'mapping failed' }, { status: 502 })
  }
}
