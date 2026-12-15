import { NextRequest, NextResponse } from 'next/server'
import { aggregateJobs } from '@/lib/sources'
import { rateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const maxDuration = 60
export const dynamic = 'force-dynamic' // never cache the route

// GET /api/search?locationType=remote&seniority=Junior
// Pulls from every available source (8 free + any key-gated ones), merges,
// dedupes, and filters. Resilient: a failing source is skipped, not fatal.
export async function GET(req: NextRequest) {
  // Each search fans out ~40 outbound requests + DB writes — cap it.
  const limit = rateLimit(req, { windowMs: 60_000, max: 6 })
  if (!limit.allowed) return NextResponse.json({ success: false, error: 'Too many searches — wait a minute.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfter || 60) } })
  const sp = req.nextUrl.searchParams
  const ltRaw = sp.get('locationType')
  const locationType = ltRaw && ltRaw !== 'any' ? ltRaw : undefined
  const seniority = sp.get('seniority') || 'Junior'
  const roles = (sp.get('roles') || '').split(',').map((r) => r.trim()).filter(Boolean)

  try {
    const { jobs, sourceErrors, sources } = await aggregateJobs({ locationType, seniority, roles })
    return NextResponse.json({
      success: true,
      count: jobs.length,
      sources,
      sourceErrors,
      filters: { locationType: locationType || 'any', seniority },
      jobs,
    })
  } catch (err: unknown) {
    console.error(err)
    const message = 'Something went wrong — please try again.'
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
