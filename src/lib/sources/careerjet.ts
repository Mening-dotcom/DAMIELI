// Careerjet — aggregator with a Costa Rica locale (careerjet.co.cr). Free
// affiliate API key at careerjet.com/partners → set CAREERJET_AFFID in Vercel.
// Their API requires forwarding the end user's IP and user-agent.
import { NextRequest } from 'next/server'
import type { NormalizedJob } from './types'
import { stripHtml } from './util'

export async function fetchCareerjetJobs(opts: { keywords: string; req?: NextRequest }): Promise<NormalizedJob[]> {
  const affid = process.env.CAREERJET_AFFID
  if (!affid) return []
  try {
    const ip = opts.req?.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '190.0.0.1'
    const ua = opts.req?.headers.get('user-agent') || 'Mozilla/5.0'
    const params = new URLSearchParams({
      locale_code: 'en_CR', keywords: opts.keywords, affid,
      user_ip: ip, user_agent: ua, pagesize: '50', sort: 'date',
    })
    const res = await fetch(`https://public.api.careerjet.net/search?${params}`, { cache: 'no-store' })
    if (!res.ok) return []
    const data = await res.json()
    const rows: any[] = Array.isArray(data?.jobs) ? data.jobs : []
    return rows.map((j: any) => ({
      source: 'careerjet',
      title: String(j.title || 'Untitled role'),
      company: String(j.company || 'Unknown'),
      description: stripHtml(String(j.description || '')).slice(0, 3000),
      remoteType: /remote|remoto/i.test(String(j.title) + String(j.description)) ? ('remote' as const) : ('unknown' as const),
      location: String(j.locations || 'Costa Rica'),
      salaryText: j.salary ? String(j.salary) : null,
      postedAt: j.date ? String(j.date) : null,
      url: String(j.url || 'https://www.careerjet.co.cr'),
    }))
  } catch { return [] }
}
