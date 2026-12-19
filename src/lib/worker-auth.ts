// Auth for the local apply-agent (worker): header `x-worker-secret` compared
// timing-safe against env WORKER_SECRET. The secret lives only in Vercel env
// and in the worker's local .env — never in this public repo.
import { createHash, timingSafeEqual } from 'crypto'
import type { NextRequest } from 'next/server'

export function checkWorkerSecret(req: NextRequest): boolean {
  const secret = process.env.WORKER_SECRET || ''
  // Refuse to run with a missing or weak secret — fail CLOSED.
  if (secret.length < 16) return false
  const header = req.headers.get('x-worker-secret') || ''
  if (!header) return false
  // Hash both sides to equal length so timingSafeEqual never throws.
  const a = createHash('sha256').update(header).digest()
  const b = createHash('sha256').update(secret).digest()
  return timingSafeEqual(a, b)
}
