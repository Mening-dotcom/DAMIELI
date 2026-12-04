// amazon.jobs — Amazon's own public search JSON, filtered to Costa Rica.
// Direct employer source: the user's target company, in their country.
import type { NormalizedJob } from './types'
import { stripHtml } from './util'

export async function fetchAmazonJobsCR(): Promise<NormalizedJob[]> {
  try {
    const url = 'https://www.amazon.jobs/en/search.json?normalized_country_code%5B%5D=CRI&result_limit=100&offset=0&sort=recent'
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, cache: 'no-store' })
    if (!res.ok) return []
    const data = await res.json()
    const rows: any[] = Array.isArray(data?.jobs) ? data.jobs : []
    return rows.map((j: any) => ({
      source: 'amazon',
      title: String(j.title || 'Untitled role'),
      company: 'Amazon',
      description: stripHtml(String(j.description_short || j.description || j.basic_qualifications || '')).slice(0, 3000),
      remoteType: /virtual|remote/i.test(String(j.location || '') + String(j.title || '')) ? ('remote' as const) : ('onsite' as const),
      location: String(j.normalized_location || j.location || 'Costa Rica'),
      salaryText: null,
      postedAt: j.posted_date ? String(j.posted_date) : null,
      url: j.job_path ? `https://www.amazon.jobs${j.job_path}` : 'https://www.amazon.jobs',
    }))
  } catch { return [] }
}
