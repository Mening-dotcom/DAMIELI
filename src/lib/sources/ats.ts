// Direct company ATS feeds (Greenhouse + Lever) — jobs straight from each
// company's own hiring system: freshest data, full descriptions, and the apply
// link goes to the EMPLOYER, so a pay-to-apply middleman is impossible.
// Boards below were live-verified (public API responds with jobs).
import type { NormalizedJob } from './types'
import { stripHtml } from './util'

// Tier 1 — LATAM-friendly / worldwide-remote companies, fetched WITH full
// descriptions on every refresh (verified public boards).
const GREENHOUSE_BOARDS = ['gitlab', 'clara', 'ebanx', 'vtex', 'wizeline', 'sezzle']
const LEVER_BOARDS = ['kavak']

// Tier 2 — the world's top companies (all live-verified). Fetched WITHOUT
// descriptions and only during the daily deep harvest; kept only when the
// location looks applyable (remote / LATAM / Costa Rica / Americas), then they
// accumulate in the job pool. ~6,000 postings across these boards.
const MEGA_GREENHOUSE = ['anthropic', 'openai', 'stripe', 'databricks', 'cloudflare', 'mongodb', 'datadog', 'elastic', 'canonical', 'brex', 'coinbase', 'roblox', 'affirm', 'airbnb', 'robinhood', 'reddit', 'scaleai', 'pinterest', 'figma', 'intercom', 'asana', 'instacart', 'gusto', 'vercel', 'dropbox', 'duolingo', 'twitch', 'discord']
const MEGA_LEVER = ['spotify', 'palantir', 'veeva', 'outreach']
const APPLYABLE_LOC = /remote|anywhere|worldwide|global|latin ?america|latam|costa rica|americas|virtual/i

async function fetchGreenhouse(slug: string, withContent = true): Promise<NormalizedJob[]> {
  try {
    const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs${withContent ? '?content=true' : ''}`, {
      headers: { 'User-Agent': 'DAMIELI personal job-search tool' }, cache: 'no-store',
    })
    if (!res.ok) return []
    const data = await res.json()
    const rows: any[] = Array.isArray(data?.jobs) ? data.jobs : []
    return rows.map((j: any) => ({
      source: 'ats',
      title: String(j.title || 'Untitled role'),
      company: slug === 'gitlab' ? 'GitLab' : slug.charAt(0).toUpperCase() + slug.slice(1),
      description: stripHtml(String(j.content || '')).slice(0, 3000),
      remoteType: /remote/i.test(String(j.location?.name || '')) ? ('remote' as const) : ('unknown' as const),
      location: String(j.location?.name || ''),
      salaryText: null,
      postedAt: j.updated_at ? String(j.updated_at) : null,
      url: String(j.absolute_url || `https://boards.greenhouse.io/${slug}`),
    }))
  } catch { return [] }
}

async function fetchLever(slug: string): Promise<NormalizedJob[]> {
  try {
    const res = await fetch(`https://api.lever.co/v0/postings/${slug}?mode=json`, {
      headers: { 'User-Agent': 'DAMIELI personal job-search tool' }, cache: 'no-store',
    })
    if (!res.ok) return []
    const rows = await res.json()
    if (!Array.isArray(rows)) return []
    return rows.map((j: any) => ({
      source: 'ats',
      title: String(j.text || 'Untitled role'),
      company: slug.charAt(0).toUpperCase() + slug.slice(1),
      description: stripHtml(String(j.descriptionPlain || j.description || '')).slice(0, 3000),
      remoteType: /remote/i.test(String(j.categories?.location || '')) ? ('remote' as const) : ('unknown' as const),
      location: String(j.categories?.location || ''),
      salaryText: null,
      postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : null,
      url: String(j.hostedUrl || `https://jobs.lever.co/${slug}`),
    }))
  } catch { return [] }
}

export async function fetchAtsJobs(deep = false): Promise<NormalizedJob[]> {
  const tier1 = [
    ...GREENHOUSE_BOARDS.map((s) => fetchGreenhouse(s, true)),
    ...LEVER_BOARDS.map(fetchLever),
  ]
  // Deep harvest (daily cron): sweep the mega boards title-only and keep only
  // the postings a Costa-Rica applicant could plausibly hold.
  const tier2 = deep
    ? [...MEGA_GREENHOUSE.map((s) => fetchGreenhouse(s, false)), ...MEGA_LEVER.map(fetchLever)]
    : []
  const results = await Promise.all([...tier1, ...tier2])
  const tier1Count = GREENHOUSE_BOARDS.length + LEVER_BOARDS.length
  return results
    .flatMap((rows, i) => (i < tier1Count ? rows : rows.filter((j) => APPLYABLE_LOC.test(j.location || ''))))
}
