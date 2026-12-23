import { NextRequest, NextResponse } from 'next/server'
import { pingDb, prunePoolJobs, purgeBlockedPool } from '@/lib/db'
import { aggregateJobs } from '@/lib/sources'
import { BLOCKED_DOMAINS } from '@/lib/sources/util'
import { getUserIdFromRequest } from '@/lib/auth'
import { findUserById } from '@/lib/db'

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'menabravo.steven@gmail.com').toLowerCase()

// The harvest fires 120+ outbound requests and DELETES stale rows, so it must
// never be triggerable by strangers. Allowed: Vercel cron (sends
// 'Authorization: Bearer <CRON_SECRET>'), or the owner while logged in.
async function harvestAllowed(req: NextRequest): Promise<boolean> {
  const secret = process.env.CRON_SECRET
  if (secret && req.headers.get('authorization') === `Bearer ${secret}`) return true
  const uid = getUserIdFromRequest(req)
  if (!uid) return false
  const u = await findUserById(uid)
  return !!u && String(u.email).toLowerCase() === ADMIN_EMAIL
}

// Hit daily by the Vercel Cron in vercel.json so the free-tier Supabase
// project always sees activity and never auto-pauses.
// With ?harvest=1 it also runs a broad job fetch: aggregateJobs persists every
// live job into the accumulating pool, then stale rows (>30 days unseen) are
// pruned — the pool grows daily even if no user refreshes.
export const dynamic = 'force-dynamic'
export const maxDuration = 300 // harvest barre ~240 tableros

const HARVEST_ROLES = ['customer support', 'technical support', 'interpreter', 'medical biller', 'collections specialist', 'qa tester', 'developer', 'virtual assistant', 'data entry', 'sales development']

export async function GET(req: NextRequest) {
  try {
    const ok = await pingDb()
    let harvested: number | undefined
    if (req.nextUrl.searchParams.get('harvest') === '1') {
      if (!(await harvestAllowed(req))) return NextResponse.json({ ok, db: ok ? 'up' : 'error', harvest: 'unauthorized' }, { status: 401 })
      const { jobs } = await aggregateJobs({ locationType: 'remote', seniority: 'Junior', roles: HARVEST_ROLES, deep: true })
      harvested = jobs.length
      await prunePoolJobs(30)
      await purgeBlockedPool(BLOCKED_DOMAINS)
    }
    return NextResponse.json({ ok, db: ok ? 'up' : 'error', ...(harvested !== undefined ? { harvested } : {}) }, { status: ok ? 200 : 500 })
  } catch (err: unknown) {
    console.error(err)
    const message = 'Something went wrong — please try again.'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
