// Jooble — worldwide aggregator WITH a Costa Rica site (cr.jooble.org), so it
// reaches local CR boards server-side legally. Free API key by request at
// https://jooble.org/api/about → set JOOBLE_KEY in Vercel and this turns on.
import type { NormalizedJob } from './types'
import { stripHtml } from './util'

export async function fetchJoobleJobs(opts: { keywords: string; location?: string }): Promise<NormalizedJob[]> {
  const key = process.env.JOOBLE_KEY
  if (!key) return []
  try {
    const res = await fetch(`https://jooble.org/api/${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keywords: opts.keywords, location: opts.location || 'Costa Rica' }),
      cache: 'no-store',
    })
    if (!res.ok) return []
    const data = await res.json()
    const rows: any[] = Array.isArray(data?.jobs) ? data.jobs : []
    return rows.map((j: any) => ({
      source: 'jooble',
      title: String(j.title || 'Untitled role'),
      company: String(j.company || 'Unknown'),
      description: stripHtml(String(j.snippet || '')).slice(0, 3000),
      remoteType: /remote|remoto/i.test(String(j.title) + String(j.snippet)) ? ('remote' as const) : ('unknown' as const),
      location: String(j.location || ''),
      salaryText: j.salary ? String(j.salary) : null,
      postedAt: j.updated ? String(j.updated) : null,
      url: String(j.link || 'https://cr.jooble.org'),
    }))
  } catch { return [] }
}
