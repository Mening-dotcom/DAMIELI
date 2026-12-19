// POST /api/worker/status — the worker reports a state transition.
// Only transitions in LEGAL_TRANSITIONS are accepted, and the worker may only
// set filling / ready_to_submit / failed (applied = human, expired = cron).
import { NextRequest, NextResponse } from 'next/server'
import { checkWorkerSecret } from '@/lib/worker-auth'
import { getApplyItem, setApplyStatus } from '@/lib/db'
import { canTransition, WORKER_SETTABLE, type ApplyStatus } from '@/lib/applyStates'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  if (!checkWorkerSecret(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: { id?: string; status?: string; note?: string; receiptPath?: string; unanswered?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 })
  }

  const id = String(body.id || '')
  const to = String(body.status || '')
  if (!id || !to) return NextResponse.json({ ok: false, error: 'id and status are required' }, { status: 400 })
  if (!WORKER_SETTABLE.has(to as ApplyStatus)) {
    return NextResponse.json({ ok: false, error: `worker may not set status "${to}"` }, { status: 403 })
  }

  const item = await getApplyItem(id)
  if (!item) return NextResponse.json({ ok: false, error: 'unknown id' }, { status: 404 })
  if (!canTransition(item.status, to)) {
    return NextResponse.json({ ok: false, error: `illegal transition ${item.status}→${to}` }, { status: 409 })
  }

  const unanswered = Array.isArray(body.unanswered)
    ? (body.unanswered as unknown[]).slice(0, 50).map((u) => String(u).slice(0, 300))
    : undefined
  const done = await setApplyStatus(id, item.status, to, {
    note: body.note !== undefined ? String(body.note) : undefined,
    receiptUrl: body.receiptPath !== undefined ? String(body.receiptPath) : undefined,
    unanswered,
  })
  // Guarded update lost a race (row moved since we read it) → treat as conflict.
  if (!done) return NextResponse.json({ ok: false, error: 'conflict — state changed concurrently' }, { status: 409 })
  return NextResponse.json({ ok: true })
}
