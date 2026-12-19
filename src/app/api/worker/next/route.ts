// GET /api/worker/next — the local apply-agent claims the oldest queued item.
// Contract lives in PLAN.md (FASE 0). Auth: x-worker-secret (timing-safe).
// Side effects: stale-claim recovery, then an atomic claim (queued → claimed).
import { NextRequest, NextResponse } from 'next/server'
import { checkWorkerSecret } from '@/lib/worker-auth'
import { claimNextApply, recoverStaleClaims, getAppState } from '@/lib/db'
import { STALE_CLAIM_MINUTES } from '@/lib/applyStates'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  if (!checkWorkerSecret(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  await recoverStaleClaims(STALE_CLAIM_MINUTES)

  const item = await claimNextApply()
  if (!item) return NextResponse.json({ item: null })

  // Profile of the item's OWNER — multi-user safe by construction.
  const state = await getAppState(item.userId)
  const profile = state && typeof state === 'object' ? (state as { profile?: unknown }).profile || {} : {}

  return NextResponse.json({
    item,
    profile,
    rules: {
      neverSubmit: true,              // principle #1: a human presses Submit
      demographics: 'prefer_not_to_answer',
      neverInvent: true,              // principle #2: unanswerable → unanswered[]
    },
  })
}
