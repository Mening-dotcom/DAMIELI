// Daily-cap gate for the AI endpoints. Every Claude call costs real money from
// the owner's API key, so each identity gets a daily budget: logged-in users a
// generous one, anonymous visitors (keyed by IP) a small one, and the owner
// account none at all. Backed by bumpUsage (Supabase) — fails open if the
// metering table is missing.
import { NextRequest } from 'next/server'
import { getUserIdFromRequest } from './auth'
import { findUserById, bumpUsage } from './db'

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'menabravo.steven@gmail.com').toLowerCase()

// HARD WALLET GUARD: a GLOBAL daily ceiling on Claude calls shared by every
// NON-owner user — the worst day costs well under $1; the owner is unlimited.
const GLOBAL_LIMITS: Record<string, number> = { match: 150, generate: 20, roles: 30, fetch: 15 }

export async function checkDailyCap(
  req: NextRequest,
  kind: 'match' | 'generate' | 'roles' | 'fetch',
  userLimit: number,
  anonLimit: number,
): Promise<{ allowed: boolean; message?: string }> {
  const userId = getUserIdFromRequest(req)
  if (userId) {
    const user = await findUserById(userId)
    // Owner: NO limits of any kind — it's his wallet, his call.
    if (user && String(user.email).toLowerCase() === ADMIN_EMAIL) return { allowed: true }
  }
  // Everyone else shares one global daily ceiling: the worst possible day for
  // the owner's wallet stays well under $1 regardless of who does what.
  const g = await bumpUsage('GLOBAL', kind, GLOBAL_LIMITS[kind] ?? 100)
  if (!g.allowed) return { allowed: false, message: 'Daily AI budget for the whole app is used up — resets at midnight UTC. Job search still works.' }
  if (userId) {
    const r = await bumpUsage(userId, kind, userLimit)
    if (r.allowed) return { allowed: true }
    return { allowed: false, message: `Daily ${kind} limit reached (${userLimit}/day) — resets at midnight UTC.` }
  }
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const r = await bumpUsage('ip:' + ip, kind, anonLimit)
  if (r.allowed) return { allowed: true }
  return { allowed: false, message: 'Daily limit reached — sign in for a higher allowance.' }
}
