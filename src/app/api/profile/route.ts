import { NextRequest, NextResponse } from 'next/server'
import { getAppState, saveAppState } from '@/lib/db'
import { getUserIdFromRequest } from '@/lib/auth'
import { rateLimit } from '@/lib/rate-limit'

export async function GET(req: NextRequest) {
  try {
    const userId = getUserIdFromRequest(req)
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const state = await getAppState(userId)
    return NextResponse.json({ success: true, state })
  } catch (err: unknown) {
    console.error(err)
    const message = 'Something went wrong — please try again.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = getUserIdFromRequest(req)
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const limit = rateLimit(req, { windowMs: 60_000, max: 60 })
    if (!limit.allowed) return NextResponse.json({ error: 'Too many saves — slow down.' }, { status: 429 })
    const raw = await req.text()
    // Storage abuse guard: a real profile + history is well under 1 MB.
    if (raw.length > 1_000_000) return NextResponse.json({ error: 'Profile too large' }, { status: 413 })
    const body = JSON.parse(raw)
    const state = body?.state || body
    const { profile, stats, history, templateId, outputLanguage } = state || {}
    if (!profile || stats === undefined) {
      return NextResponse.json({ error: 'Missing profile or stats' }, { status: 400 })
    }
    await saveAppState(userId, { profile, stats, history, templateId, outputLanguage })
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    console.error(err)
    const message = 'Something went wrong — please try again.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
