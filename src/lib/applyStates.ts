// Apply-queue state machine — single source of truth (see PLAN.md "Contratos").
// Any transition not listed here is illegal and the API answers 409.

export type ApplyStatus =
  | 'queued' | 'claimed' | 'filling' | 'ready_to_submit'
  | 'applied' | 'failed' | 'expired'

export const LEGAL_TRANSITIONS: Record<ApplyStatus, ApplyStatus[]> = {
  queued: ['claimed'],                       // worker claims (GET /api/worker/next)
  claimed: ['filling', 'queued'],            // worker starts / recovery timeout
  filling: ['ready_to_submit', 'failed', 'queued'], // done / real error / recovery
  ready_to_submit: ['applied', 'expired'],   // HUMAN submits / cron expires
  failed: ['queued'],                        // human retry (FASE 5)
  applied: [],                               // terminal
  expired: [],                               // terminal
}

// Statuses the WORKER may set via POST /api/worker/status. `applied` belongs
// to the human ("Ya la envié" button) and `expired` to the cron — never the worker.
export const WORKER_SETTABLE = new Set<ApplyStatus>(['filling', 'ready_to_submit', 'failed'])

export function canTransition(from: string, to: string): boolean {
  const allowed = LEGAL_TRANSITIONS[from as ApplyStatus]
  return Array.isArray(allowed) && allowed.includes(to as ApplyStatus)
}

// Minutes after which a claimed/filling item is considered abandoned (dead
// worker) and returns to the queue. Checked inside GET /api/worker/next.
export const STALE_CLAIM_MINUTES = 15
