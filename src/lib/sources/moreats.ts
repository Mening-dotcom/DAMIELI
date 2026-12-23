// More direct-employer ATS platforms (public APIs, apply link = the employer).
// Ashby — the new generation of startups (AI labs, dev tools).
// SmartRecruiters — large corporations and BPOs, QUERYABLE BY COUNTRY: the
// Costa-Rica filter surfaces real local jobs (Sutherland, Experian, Alorica…).
import type { NormalizedJob } from './types'
import { stripHtml } from './util'

// Live-verified org slugs (API responds with jobs).
export const ASHBY_ORGS = ['sierra', 'cohere', 'elevenlabs', 'supabase', 'lovable', 'vanta', 'modal', 'replit', 'openart', 'linear', 'posthog', 'runway',
  // Dec 2026 expansion — all live-verified:
  'cognition', 'langchain', 'temporal', 'decagon', 'n8n', 'exa', 'render', 'dust', 'anyscale', 'warp', 'character', 'firecrawl', 'infisical', 'pinecone', 'resend', 'railway', 'llamaindex', 'mintlify', 'poolside', 'inngest', 'clerk', 'knock', 'weaviate', 'relevanceai', 'notion', 'zapier', 'plaid', 'ramp',
  // Dec 2026 mega expansion (live-verificados):
  'circle','alchemy','paxos','belvo','docker','snyk','influxdata','redis','airbyte','prefect','astronomer','clickhouse','percona','fullstory','hightouch','amplitude','vultr','midjourney','perplexity','synthesia','roboflow','encord','deepgram','runpod','cerebras','baseten','lambda','fireworks','clickup','thinkific','paddle','gainsight','iterable','merge','persona','gorgias','nylas','chilipiper','trulioo','helpscout','close','socure','buffer','1password','surfshark','addi','voodoo','supercell','patreon','substack','quora','alma','headway','eightsleep','whoop','babbel','preply','cambly','uniswap']
export const SMARTRECRUITERS_CR = ['Sutherland', 'Experian', 'Alorica', 'TTEC']

export async function fetchAshbyJobs(org: string): Promise<NormalizedJob[]> {
  try {
    const res = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${org}`, {
      headers: { 'User-Agent': 'DAMIELI personal job-search tool' }, cache: 'no-store',
    })
    if (!res.ok) return []
    const data = await res.json()
    const rows: any[] = Array.isArray(data?.jobs) ? data.jobs : []
    return rows.map((j: any) => ({
      source: 'ats',
      title: String(j.title || 'Untitled role'),
      company: org.charAt(0).toUpperCase() + org.slice(1),
      description: stripHtml(String(j.descriptionHtml || '')).slice(0, 3000),
      remoteType: j.isRemote ? ('remote' as const) : ('unknown' as const),
      location: [j.location, ...(Array.isArray(j.secondaryLocations) ? j.secondaryLocations.map((l: any) => l?.location) : [])].filter(Boolean).join(', '),
      salaryText: null,
      postedAt: j.publishedAt ? String(j.publishedAt) : null,
      url: String(j.jobUrl || j.applyUrl || `https://jobs.ashbyhq.com/${org}`),
    }))
  } catch { return [] }
}

export async function fetchSmartRecruitersCRJobs(company: string): Promise<NormalizedJob[]> {
  try {
    const res = await fetch(`https://api.smartrecruiters.com/v1/companies/${company}/postings?country=cr&limit=100`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }, cache: 'no-store',
    })
    if (!res.ok) throw new Error(`smartrecruiters ${company}: HTTP ${res.status}`)
    const data = await res.json()
    const rows: any[] = Array.isArray(data?.content) ? data.content : []
    return rows.map((j: any) => ({
      source: 'smartrecruiters-cr', // its own source name → counts as LOCAL (onsite-in-CR is applyable)
      title: String(j.name || 'Untitled role'),
      company,
      description: '', // list API has no description; title+company+CR location carry the match
      remoteType: j.location?.remote ? ('remote' as const) : ('onsite' as const),
      location: [j.location?.city, 'Costa Rica'].filter(Boolean).join(', '),
      salaryText: null,
      postedAt: j.releasedDate ? String(j.releasedDate) : null,
      url: `https://jobs.smartrecruiters.com/${encodeURIComponent(company)}/${j.id}`,
    }))
  } catch (e) { throw e instanceof Error ? e : new Error('smartrecruiters failed') }
}
