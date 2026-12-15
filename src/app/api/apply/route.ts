import { NextRequest, NextResponse } from 'next/server'
import { getUserIdFromRequest } from '@/lib/auth'
import { enqueueApply, listApplyQueue } from '@/lib/db'
import { applyPlatform } from '@/lib/applyPlatform'
import { rateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'

// GET /api/apply  → the user's apply queue (status of each ⚡ Apply).
export async function GET(req: NextRequest) {
  const userId = getUserIdFromRequest(req)
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json({ success: true, items: await listApplyQueue(userId) })
}

// POST /api/apply  { url, title, company }  → enqueue a direct-platform job.
export async function POST(req: NextRequest) {
  const userId = getUserIdFromRequest(req)
  if (!userId) return NextResponse.json({ error: 'Sign in to apply' }, { status: 401 })
  const limit = rateLimit(req, { windowMs: 60_000, max: 30 })
  if (!limit.allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  try {
    const { url, title, company } = await req.json()
    const platform = applyPlatform(url)
    if (!url || !platform) return NextResponse.json({ error: 'Only supported direct-apply platforms can be queued' }, { status: 400 })
    const id = Math.random().toString(36).slice(2, 12)
    const res = await enqueueApply({ id, userId, url: String(url), title: String(title || ''), company: String(company || ''), platform })
    if (!res.ok) return NextResponse.json({ error: 'Could not queue (is apply_queue.sql run?)' }, { status: 500 })
    return NextResponse.json({ success: true, already: !!res.already })
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 })
  }
}
