// Google Jobs via SerpAPI (free tier: 100 searches/month, no card needed).
// Key-gated: set SERPAPI_KEY in Vercel and this source turns on by itself.
// The aggregator sends exactly TWO queries per refresh to respect the quota.
import type { NormalizedJob } from './types'
import { stripHtml } from './util'

export async function fetchGoogleJobs(opts: { query: string }): Promise<NormalizedJob[]> {
  const key = process.env.SERPAPI_KEY
  if (!key) return []
  try {
    const url = `https://serpapi.com/search.json?engine=google_jobs&q=${encodeURIComponent(opts.query)}&hl=en&api_key=${key}`
    const res = await fetch(url, { cache: 'no-store' })
    if (!res.ok) return []
    const data = await res.json()
    const rows: any[] = Array.isArray(data?.jobs_results) ? data.jobs_results : []
    return rows.map((j: any) => ({
      source: 'google-jobs',
      title: String(j.title || 'Untitled role'),
      company: String(j.company_name || 'Unknown'),
      description: stripHtml(String(j.description || '')).slice(0, 3000),
      remoteType: j.detected_extensions?.work_from_home ? ('remote' as const) : ('unknown' as const),
      location: String(j.location || ''),
      salaryText: j.detected_extensions?.salary ? String(j.detected_extensions.salary) : null,
      postedAt: null,
      url: String(j.apply_options?.[0]?.link || j.share_link || 'https://www.google.com/search?q=jobs'),
    }))
  } catch { return [] }
}
