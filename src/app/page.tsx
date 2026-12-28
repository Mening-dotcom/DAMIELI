'use client'
import { useState, useEffect, useRef } from 'react'
import { AppState, UserProfile, Job, Education, Certification, Language, GeneratedCV, CVData, JobListing } from '@/lib/types'
import { loadState, saveState, calcProfileStrength, buildProfileText, uid, defaultProfile, defaultState } from '@/lib/state'
import { renderCV } from '@/lib/templates'
import { resolveTemplateId } from '@/lib/export'
import { HistoryTab } from '@/components/HistoryTab'
import { SettingsTab } from '@/components/SettingsTab'
import { JobsTab } from '@/components/JobsTab'
import { GenerateTab } from '@/components/GenerateTab'
import { ProfileTab } from '@/components/ProfileTab'
import { ProfileModals } from '@/components/ProfileModals'
import { AuthModal } from '@/components/AuthModal'
import { SurveyModal } from '@/components/SurveyModal'
import { surveyRolesToFamilies, familyMatch, MANAGER_RX } from '@/lib/taxonomy'
import { FlowShell } from '@/components/FlowShell'
import { HomeFlow } from '@/components/HomeFlow'


// ─── Main App ──────────────────────────────────────────────────────
export default function App() {
  const [state, setState] = useState<AppState>({ profile: defaultProfile, history: [], stats: { cvsGenerated: 0, jobsAnalyzed: 0, totalTimeSaved: 0 }, templateId: 'modern', outputLanguage: 'English' })
  const [screen, setScreen] = useState<'home' | 'jobs' | 'settings' | 'profile' | 'generate' | 'history'>('home')
  const [modal, setModal] = useState<string | null>(null)
  const [editIdx, setEditIdx] = useState<number | null>(null)
  const [generating, setGenerating] = useState(false)
  const [genStatus, setGenStatus] = useState('')
  const [currentCV, setCurrentCV] = useState<GeneratedCV | null>(null)
  const [jobUrl, setJobUrl] = useState('')
  const [jobText, setJobText] = useState('')
  const [jobCompany, setJobCompany] = useState('')
  const [jobRole, setJobRole] = useState('')
  const [fetchingUrl, setFetchingUrl] = useState(false)
  // --- Jobs tab state (job discovery) ---
  const [jobsList, setJobsList] = useState<JobListing[]>([])
  const [jobsLoading, setJobsLoading] = useState(false)
  const [jobsError, setJobsError] = useState('')
  const [jobsPage, setJobsPage] = useState(1)
  const [expandedJob, setExpandedJob] = useState<number | null>(null)
  const [matching, setMatching] = useState(false)
  const [matchProgress, setMatchProgress] = useState('')
  const [rolesLoading, setRolesLoading] = useState(false)
  const [jobsSources, setJobsSources] = useState(0)
  // Remote-friendly starter roles — replaced automatically from the user's
  // profile the first time they open the Jobs tab (see auto-pick effect).
  const [surveySkip, setSurveySkip] = useState(() => { try { return window.localStorage.getItem('damieli_survey_skip') === '1' } catch { return false } })
  const [surveyOpen, setSurveyOpen] = useState(false)
  const [searchPrefs, setSearchPrefs] = useState({ modality: 'remote', seniority: 'Junior', minSalary: 0, zone: '', keywords: 'customer service, customer support, virtual assistant, data entry, QA tester, IT support', onlyApplyable: true })
  useEffect(() => {
    try {
      const r = typeof window !== 'undefined' ? window.localStorage.getItem('damieli_search_prefs') : null
      if (r) setSearchPrefs(prev => ({ ...prev, ...JSON.parse(r) }))
    } catch { /* ignore */ }
  }, [])
  // Saved / Applied tracking (per job, persisted locally)
  const [jobStatusMap, setJobStatusMap] = useState<Record<string, string>>({})
  const [savedJobs, setSavedJobs] = useState<Record<string, { url: string; title: string; company: string; description?: string; savedAt: string }>>(() => {
    if (typeof window === 'undefined') return {}
    try { return JSON.parse(window.localStorage.getItem('damieli_saved_jobs') || '{}') } catch { return {} }
  })
  const [jobView, setJobView] = useState<'all' | 'saved' | 'applied' | 'hidden'>('all')
  useEffect(() => {
    try {
      const r = typeof window !== 'undefined' ? window.localStorage.getItem('damieli_job_status') : null
      if (r) setJobStatusMap(JSON.parse(r))
    } catch { /* ignore */ }
  }, [])
  function markJob(job: JobListing, status: 'saved' | 'applied' | 'hidden') {
    // SIN updaters anidados: React 18 descarta setState impuros silenciosamente.
    const key = String(job.url || job.title || '')
    const cleared = jobStatusMap[key] === status
    const next = { ...jobStatusMap }
    if (cleared) delete next[key] // tap de nuevo = quitar
    else next[key] = status
    setJobStatusMap(next)
    try { window.localStorage.setItem('damieli_job_status', JSON.stringify(next)) } catch { /* ignore */ }
    // Guardar el JOB COMPLETO para que "Guardados" sobreviva la rotación del pool.
    const out = { ...savedJobs }
    if (!cleared && (status === 'saved' || status === 'applied')) {
      out[key] = { url: job.url, title: job.title, company: job.company, description: String(job.description || '').slice(0, 2500), savedAt: out[key]?.savedAt || new Date().toISOString() }
    } else if (cleared || status === 'hidden') {
      delete out[key]
    }
    setSavedJobs(out)
    try { window.localStorage.setItem('damieli_saved_jobs', JSON.stringify(out)) } catch { /* ignore */ }
  }
  // Export the Saved jobs as a jobs.json for the local Apply Assistant.
  function exportApplyList() {
    const saved = jobsList.filter((j) => jobStatusMap[String(j.url || j.title || '')] === 'saved')
    const list = (saved.length ? saved : jobsList).map((j) => ({ title: j.title, url: j.url }))
    if (!list.length) return
    const blob = new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'jobs.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  // Import the jobs.json written by the local Apply Assistant (Computrabajo CR
  // jobs that Vercel's IP can't fetch) so they join the pool and get AI-scored.
  function importCrJobs(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      try {
        const arr = JSON.parse(String(ev.target?.result || '[]'))
        if (!Array.isArray(arr)) throw new Error('not a list')
        const existing = new Set(jobsList.map((j) => j.url))
        const imported: JobListing[] = arr
          .filter((r: any) => r && r.title && r.url && !existing.has(String(r.url)))
          .map((r: any) => ({
            source: 'computrabajo',
            title: String(r.title),
            company: String(r.company || 'See listing'),
            description: String(r.description || ''),
            url: String(r.url),
            location: String(r.location || 'Costa Rica'),
            remoteType: 'unknown',
            eligibility: 'latam',
            salaryText: r.salary ? String(r.salary) : null,
            postedAt: null,
          }))
        if (imported.length) { setJobsList((prev) => [...imported, ...prev]); setJobsPage(1); setJobView('all'); setJobsError('') }
        else setJobsError('No new jobs in that file (all already in the list).')
      } catch {
        setJobsError('Could not read that file — expected the jobs.json from the Apply Assistant.')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }
  // ── Smart-match score cache ──
  // Verdicts are cached per job URL so they survive Refresh and aren't re-paid
  // every day; only NEW jobs get sent to the AI.
  type CachedScore = { score: number | null; reason: string; aiEligible?: string; aiEligReason: string; at: number }
  // v2: bump this suffix whenever the matching logic improves — it abandons
  // every cached verdict so ALL jobs get re-judged by the better matcher.
  const MATCH_CACHE_KEY = 'damieli_match_cache_v4'
  const MATCH_CACHE_MAX = 800
  const MATCH_CACHE_TTL = 14 * 864e5 // re-judge after two weeks — re-scoring is the #1 cost driver
  function readMatchCache(): Record<string, CachedScore> {
    try {
      window.localStorage.removeItem('damieli_match_cache_v2'); window.localStorage.removeItem('damieli_match_cache_v3') // clear abandoned versions
      return JSON.parse(window.localStorage.getItem(MATCH_CACHE_KEY) || '{}')
    } catch { return {} }
  }
  function writeMatchCache(entries: Record<string, CachedScore>) {
    try {
      const keys = Object.keys(entries)
      if (keys.length > MATCH_CACHE_MAX) {
        keys.sort((a, b) => (entries[a].at || 0) - (entries[b].at || 0))
        for (const k of keys.slice(0, keys.length - MATCH_CACHE_MAX)) delete entries[k]
      }
      window.localStorage.setItem(MATCH_CACHE_KEY, JSON.stringify(entries))
    } catch { /* storage full/blocked — cache is best-effort */ }
  }
  function salaryToNumber(txt: unknown): number | null {
    if (!txt) return null
    const nums = String(txt).replace(/[,.]/g, '').match(/\d{3,}/g)
    if (!nums || !nums.length) return null
    return Math.max.apply(null, nums.map((n: string) => parseInt(n, 10)))
  }
  // djb2 — tiny fingerprint to detect "profile changed since last derivation".
  function hashStr(s: string): string {
    let h = 5381
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
    return String(h)
  }
  async function loadJobs(prefs = searchPrefs) {
    setJobsLoading(true); setJobsError(''); setExpandedJob(null)
    try {
      // PROFILE-DRIVEN SEEDS: the boards need search terms, but the user
      // shouldn't have to invent them. Whenever the profile has changed since
      // the last derivation, ask the AI for fresh role seeds and merge them
      // with whatever the user typed (their words are kept, never replaced).
      const ptext = buildProfileText(state.profile)
      if (ptext.trim().length > 40 && !state.profile.jobSurvey) { // con encuesta no se adivina (y no gasta IA)
        const h = hashStr(ptext)
        let last: string | null = null
        try { last = window.localStorage.getItem('damieli_profile_roles_hash') } catch { /* ignore */ }
        if (h !== last) {
          const roles = await suggestRoles()
          if (roles) {
            const derived = roles.split(',').map((s) => s.trim()).filter(Boolean)
            const existing = (prefs.keywords || '').split(',').map((s) => s.trim()).filter(Boolean)
            const merged = Array.from(new Set([...derived, ...existing])).slice(0, 10).join(', ')
            prefs = { ...prefs, keywords: merged }
            setSearchPrefs(prefs)
            try { window.localStorage.setItem('damieli_search_prefs', JSON.stringify(prefs)) } catch { /* ignore */ }
          }
          try { window.localStorage.setItem('damieli_profile_roles_hash', h) } catch { /* ignore */ }
        }
      }
      const q = new URLSearchParams()
      if (prefs.modality && prefs.modality !== 'any') q.set('locationType', prefs.modality)
      if (prefs.seniority) q.set('seniority', prefs.seniority)
      // The role terms drive what each job site actually searches for.
      if (prefs.keywords && prefs.keywords.trim()) q.set('roles', prefs.keywords.trim())
      const res = await fetch('/api/search?' + q.toString(), { cache: 'no-store' })
      const data = await res.json()
      if (!data.success) { setJobsError(data.error || 'Failed to load jobs'); return }
      setJobsSources(data.sources || 0)
      let list: JobListing[] = data.jobs || []
      const zone = (prefs.zone || '').trim().toLowerCase()
      // NO keyword kill-filter here: the same job hides behind many titles, so
      // dropping jobs whose text lacks the user's exact words loses good
      // matches. The role terms steer the SOURCE QUERIES (expanded into whole
      // title families server-side); relevance is judged semantically by Smart
      // match. Only hard constraints (zone, salary) filter locally.
      const minSal = Number(prefs.minSalary) || 0
      list = list.filter((j) => {
        if (zone && !String(j.location || '').toLowerCase().includes(zone)) return false
        if (minSal > 0) { const n = salaryToNumber(j.salaryText); if (n !== null && n < minSal) return false }
        return true
      })
      // Rank the clearly-applyable-from-Costa-Rica jobs to the top: LATAM and
      // Worldwide first, unknown next, US-authorization-required last. Stable
      // sort keeps newest-first order within each group.
      const rank: Record<string, number> = { latam: 0, worldwide: 1, unknown: 2, us_only: 3, restricted: 4 }
      list.sort((a, b) => (rank[a.eligibility ?? ''] ?? 2) - (rank[b.eligibility ?? ''] ?? 2))
      // Re-apply cached AI verdicts so scores survive a refresh.
      const cache = readMatchCache()
      list = list.map((j) => {
        const c = cache[j.url]
        return c && Date.now() - c.at < MATCH_CACHE_TTL ? { ...j, score: c.score, reason: c.reason, aiEligible: c.aiEligible, aiEligReason: c.aiEligReason } : j
      })
      // Encuesta: roles que NO quiere ver — filtro negativo gratis.
      const avoidTerms = (state.profile.jobSurvey?.avoid || []).map((a) => a.toLowerCase()).filter(Boolean)
      let cleaned = avoidTerms.length ? list.filter((j) => !avoidTerms.some((a) => (j.title || '').toLowerCase().includes(a))) : list
      // TAXONOMIA ($0): tus FAMILIAS de rol primero (no palabras exactas);
      // titulos gerenciales al final si sos Junior. Orden estable dentro de cada grupo.
      const survey = state.profile.jobSurvey
      if (survey?.roles?.length) {
        const fams = surveyRolesToFamilies(survey.roles)
        const junior = (survey.seniority || '') === 'Junior'
        const bucket = (j: JobListing) => {
          const t = j.title || ''
          const fam = familyMatch(t, fams)
          const mgr = junior && MANAGER_RX.test(t)
          return fam && !mgr ? 0 : fam ? 1 : mgr ? 3 : 2
        }
        cleaned = cleaned.map((j, i) => [bucket(j), i, j] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , j]) => j)
      }
      setJobsList(cleaned); setJobsPage(1)
    } catch (e) {
      setJobsError(e instanceof Error ? e.message : 'Failed to load jobs')
    } finally {
      setJobsLoading(false)
    }
  }
  // Ask the AI to pick remote-friendly role search terms from the user's own
  // profile — so they never have to invent a job title. Returns a comma string
  // (or null on failure). The endpoint always falls back to a sane default.
  async function suggestRoles(): Promise<string | null> {
    try {
      const profileText = buildProfileText(state.profile)
      const res = await fetch('/api/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileText }),
      })
      const data = await res.json()
      if (data && data.success && Array.isArray(data.roles) && data.roles.length) {
        return data.roles.join(', ')
      }
    } catch { /* ignore — caller keeps current roles */ }
    return null
  }
  // Manual "re-pick" button in Settings.
  async function autoPickRoles() {
    setRolesLoading(true)
    try {
      const roles = await suggestRoles()
      if (roles) {
        const next = { ...searchPrefs, keywords: roles }
        setSearchPrefs(next)
        try { window.localStorage.setItem('damieli_search_prefs', JSON.stringify(next)) } catch { /* ignore */ }
      }
    } finally {
      setRolesLoading(false)
    }
  }
  // Semantic match scoring — one on-demand Claude call that judges REAL fit
  // (transferable skills), not keyword overlap. Runs only when you click.
  async function scoreMatches() {
    if (!jobsList.length || matching) return
    setMatching(true); setJobsError(''); setMatchProgress('')
    try {
      const fullProfile = buildProfileText(state.profile)
      if (!fullProfile || fullProfile.trim().length < 20) {
        setJobsError('Add your experience in the Profile tab first — matching needs your background.')
        return
      }
      // The profile is resent in EVERY batch — cap it so an uploaded CV text
      // doesn't multiply the token bill by 14 batches.
      const profileText = fullProfile.slice(0, 3500)
      // Only score jobs the user can act on: skip hidden ones, known-restricted
      // ones (when the CR filter is on), and jobs with a FRESH CACHED verdict —
      // those already carry their scores from load time; don't re-pay for them.
      const cache = readMatchCache()
      const cacheFresh = (u: string) => { const c = cache[u]; return !!c && Date.now() - c.at < MATCH_CACHE_TTL }
      const candidates = jobsList.filter((j) => {
        if (jobStatusMap[String(j.url || j.title || '')] === 'hidden') return false
        if (searchPrefs.onlyApplyable && (j.eligibility === 'us_only' || j.eligibility === 'restricted')) return false
        if (cacheFresh(j.url)) return false
        return true
      })
      // TAXONOMIA: con encuesta, a Haiku SOLO van jobs de tus familias de rol
      // (si hay al menos 20) — se acabo puntuar managers/ventas que no son lo tuyo.
      let pool = candidates
      const srv = state.profile.jobSurvey
      if (srv?.roles?.length) {
        const fams = surveyRolesToFamilies(srv.roles)
        const junior = (srv.seniority || '') === 'Junior'
        const famMatches = candidates.filter((j) => familyMatch(j.title || '', fams) && !(junior && MANAGER_RX.test(j.title || '')))
        if (famMatches.length >= 20) pool = famMatches
      }
      // COST ENGINEERING: a FREE lexical pre-rank (profile-word overlap,
      // computed in JS) decides WHICH 100 jobs deserve the paid LLM judgment —
      // instead of paying for whichever 100 arrived first. The LLM then only
      // refines an already-relevant shortlist.
      const profWords = new Set(fullProfile.toLowerCase().split(/[^a-záéíóúñ0-9+#.]+/).filter((w) => w.length >= 4))
      // Skills top de la encuesta pesan x3 en el pre-rank gratis (sql, sap, etc. cuentan aunque sean cortas)
      const skillWords = new Set((state.profile.jobSurvey?.topSkills || []).flatMap((s) => s.toLowerCase().split(/[^a-záéíóúñ0-9+#.]+/)).filter((w) => w.length >= 2))
      const lexScore = (j: JobListing) => {
        const hay = (j.title + ' ' + j.description.slice(0, 1500)).toLowerCase()
        let s = 0
        for (const w of hay.split(/[^a-záéíóúñ0-9+#.]+/)) { if (w.length >= 4 && profWords.has(w)) s++; if (w.length >= 2 && skillWords.has(w)) s += 3 }
        return s + (j.eligibility === 'latam' ? 8 : j.eligibility === 'worldwide' ? 4 : 0)
      }
      const capped = pool.map((j) => [lexScore(j), j] as const).sort((a, b) => b[0] - a[0]).map(([, j]) => j).slice(0, 100)
      // Small parallel batches of 15: wall time = slowest single batch.
      const CHUNK = 15
      const chunks: JobListing[][] = []
      for (let ci = 0; ci < capped.length && chunks.length < 7; ci += CHUNK) chunks.push(capped.slice(ci, ci + CHUNK))
      let failed = 0
      let done = 0
      let capMsg = ''
      if (chunks.length) setMatchProgress(`0/${chunks.length}`)

      // Local mirror of every merged verdict — React state updates are async,
      // so the finals round reads from here, not from stale jobsList.
      const localScores = new Map<string, { score: number | null; reason: string; aiEligible?: string; aiEligReason: string }>()

      const mergeScores = (chunk: JobListing[], scores: any[]) => {
        const byUrl = new Map<string, any>()
        scores.forEach((s: any) => { const j = chunk[Number(s.i)]; if (j) byUrl.set(j.url, s) })
        byUrl.forEach((s, url) => {
          const v = { score: typeof s.score === 'number' ? s.score : null, reason: s.reason ? String(s.reason) : '', aiEligible: s.eligible ? String(s.eligible).toLowerCase() : undefined, aiEligReason: s.eligReason ? String(s.eligReason) : '' }
          localScores.set(url, v)
          cache[url] = { ...v, at: Date.now() }
        })
        writeMatchCache(cache)
        // Live merge: badges appear the moment each batch lands.
        setJobsList((prev) => prev.map((j) => {
          const v = localScores.get(j.url)
          return v ? { ...j, ...v } : j
        }))
      }

      const callMatch = (jobs: JobListing[], finals = false) =>
        fetch('/api/match', {
          method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileText, finals, jobs: jobs.map((j) => ({ title: j.title, company: j.company, description: j.description, location: j.location })) }),
        })

      await Promise.all(chunks.map(async (chunk) => {
        // THE 429 RULE: a rate-limited batch WAITS (Retry-After when given) and
        // retries once instead of silently dying. If it still fails it's
        // counted and reported loudly below — never a silent partial result.
        let ok = false
        for (let attempt = 0; attempt < 2 && !ok; attempt++) {
          try {
            const res = await callMatch(chunk)
            if (res.status === 403) {
              // Daily usage cap — a policy answer, not a transient failure.
              try { const d = await res.json(); capMsg = d.error || 'Daily limit reached.' } catch { capMsg = 'Daily limit reached.' }
              break
            }
            if (res.status === 429 && attempt === 0) {
              const wait = (Number(res.headers.get('Retry-After')) || 6) * 1000 + Math.random() * 4000
              await new Promise((r) => setTimeout(r, wait))
              continue
            }
            const d = await res.json()
            if (res.ok && d.success && Array.isArray(d.scores)) { mergeScores(chunk, d.scores); ok = true }
            else if (attempt === 0) await new Promise((r) => setTimeout(r, 4000))
          } catch { if (attempt === 0) await new Promise((r) => setTimeout(r, 4000)) }
        }
        if (!ok) failed += 1
        done += 1
        setMatchProgress(`${done}/${chunks.length}`)
      }))

      // FINALS ROUND: each batch scored in isolation, so a 70 in one batch
      // isn't a 70 in another. Re-rank the provisional top together in ONE
      // call on a single consistent scale. Enhancement only — if it fails,
      // the batch scores stand.
      const withScores = jobsList.map((j) => {
        const v = localScores.get(j.url)
        if (v) return { ...j, ...v }
        const c = cache[j.url]
        return c && cacheFresh(j.url) ? { ...j, score: c.score, reason: c.reason, aiEligible: c.aiEligible, aiEligReason: c.aiEligReason } : j
      })
      const top = withScores.filter((j) => j.score != null && j.aiEligible !== 'no').sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, 25)
      if (top.length >= 10 && !capMsg) {
        setMatchProgress('final ranking…')
        try {
          const res = await callMatch(top, true)
          const d = await res.json()
          if (res.ok && d.success && Array.isArray(d.scores)) mergeScores(top, d.scores)
        } catch { /* keep batch scores */ }
      }

      // Final sort: applyable first, best fit first.
      const erank = (e: string | undefined) => (e === 'no' ? 1 : 0)
      setJobsList((prev) => [...prev].sort((a, b) => erank(a.aiEligible) - erank(b.aiEligible) || ((b.score == null ? -1 : b.score) - (a.score == null ? -1 : a.score))))
      setJobsPage(1); setExpandedJob(null)
      if (capMsg) setJobsError(capMsg)
      else if (failed > 0) setJobsError(`Matching finished with ${failed} of ${chunks.length} batches rate-limited — wait a minute and press Smart match again to fill the gaps (already-scored jobs are kept).`)
      else if (!chunks.length && top.length < 10) setJobsError('Nothing new to match — all visible jobs already have fresh scores. Refresh to fetch new jobs.')
    } catch (e) {
      setJobsError(e instanceof Error ? e.message : 'Matching failed')
    } finally {
      setMatching(false); setMatchProgress('')
    }
  }
  const [skillInput, setSkillInput] = useState('')
  const [cvTab, setCvTab] = useState<'preview' | 'raw'>('preview')
  const [tailoringNotes, setTailoringNotes] = useState('')
  const [serverHistory, setServerHistory] = useState<GeneratedCV[]>([])
  const [showUploadCV, setShowUploadCV] = useState(false)
  const [selectedTemplate, setSelectedTemplate] = useState('modern')
  const [outputLanguage, setOutputLanguage] = useState<'English' | 'Spanish'>('English')
  const [currentUser, setCurrentUser] = useState<{ id: string; email: string } | null>(null)
  const [authModal, setAuthModal] = useState<'login' | 'signup' | null>(null)
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authStatus, setAuthStatus] = useState('')
  const [syncStatus, setSyncStatus] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const previewRef = useRef<HTMLDivElement | null>(null)
  const stateRef = useRef<AppState>(state)
  const currentUserRef = useRef<{ id: string; email: string } | null>(currentUser)

  // Form state for modals
  const [jobForm, setJobForm] = useState<Partial<Job>>({})
  const [eduForm, setEduForm] = useState<Partial<Education>>({})
  const [certForm, setCertForm] = useState<Partial<Certification>>({})
  const [langForm, setLangForm] = useState<Partial<Language>>({})

  const openModal = (kind: 'job' | 'edu' | 'cert' | 'lang', form: object, idx: number | null) => {
    if (kind === 'job') setJobForm(form)
    else if (kind === 'edu') setEduForm(form)
    else if (kind === 'cert') setCertForm(form)
    else setLangForm(form)
    setEditIdx(idx)
    setModal(kind)
  }

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    currentUserRef.current = currentUser
  }, [currentUser])

  // First time the Jobs tab opens, auto-pick role search terms from the user's
  // profile (so they never invent a job title), then load jobs. Runs once per
  // device; after that it respects whatever roles the user has set.
  // First visit to the Jobs tab just triggers a load — seed derivation now
  // lives INSIDE loadJobs (profile-driven on every refresh).
  const rolesAutoRan = useRef(false)
  useEffect(() => {
    if (screen !== 'jobs' || rolesAutoRan.current) return
    rolesAutoRan.current = true
    if (!jobsList.length && !jobsLoading) loadJobs()
  }, [screen])

  const hasMeaningfulProfile = (profile?: Partial<UserProfile>) => {
    if (!profile) return false
    const textFields = [profile.name, profile.headline, profile.email, profile.phone, profile.location, profile.linkedin, profile.portfolio, profile.summary, profile.achievements, profile.uploadedCVText]
    if (textFields.some(value => typeof value === 'string' && value.trim())) return true
    return Boolean(profile.jobs?.length || profile.education?.length || profile.certifications?.length || profile.languages?.length || profile.skills?.length)
  }

  const fetchServerState = async (userId?: string | null) => {
    const activeUserId = userId ?? currentUserRef.current?.id
    if (!activeUserId) return
    try {
      const [profileRes, historyRes] = await Promise.all([
        fetch('/api/profile', { credentials: 'include' }),
        fetch('/api/history', { credentials: 'include' }),
      ])
      const profileData = await profileRes.json()
      const historyData = await historyRes.json()

      if (historyData.success) {
        setServerHistory(historyData.history)
      }

      const localState = loadState()
      const latestState = stateRef.current
      const localHasProfileData = hasMeaningfulProfile(localState.profile) || localState.history.length > 0
      const serverState = profileData.success ? profileData.state : null
      const serverProfile = serverState?.profile || {}
      const serverStats = serverState?.stats || latestState.stats
      const serverHistory = serverState?.history || (historyData.success ? historyData.history : localState.history)
      const serverTemplateId = serverState?.templateId || localState.templateId || defaultState.templateId
      const serverOutputLanguage = serverState?.outputLanguage || localState.outputLanguage || defaultState.outputLanguage
      const localIsDefault = localState.profile.name === defaultProfile.name && localState.history.length === 0
      const localHasMeaningfulData = hasMeaningfulProfile(localState.profile)
      const serverHasProfileData = hasMeaningfulProfile(serverProfile)

      if (serverHasProfileData || localIsDefault || !localHasMeaningfulData) {
        const mergedState: AppState = {
          profile: serverHasProfileData ? { ...defaultProfile, ...serverProfile } : { ...defaultProfile, ...localState.profile },
          history: serverHistory,
          stats: { ...latestState.stats, ...localState.stats, ...serverStats },
          templateId: serverTemplateId,
          outputLanguage: serverOutputLanguage,
        }
        setSelectedTemplate(resolveTemplateId(mergedState.templateId))
        setOutputLanguage((mergedState.outputLanguage || 'English') as 'English' | 'Spanish')
        save(mergedState)
      } else if (localHasProfileData) {
        const mergedState: AppState = {
          profile: { ...defaultProfile, ...localState.profile },
          history: serverHistory,
          stats: { ...latestState.stats, ...localState.stats, ...stateRef.current.stats },
          templateId: serverTemplateId,
          outputLanguage: serverOutputLanguage,
        }
        setSelectedTemplate(resolveTemplateId(mergedState.templateId))
        setOutputLanguage((mergedState.outputLanguage || 'English') as 'English' | 'Spanish')
        save(mergedState)
        await saveToServer(mergedState, activeUserId)
      }
    } catch {
      // ignore server state errors in the UI
    }
  }

  const fetchAuthState = async () => {
    try {
      setSyncStatus('Checking account...')
      const res = await fetch('/api/auth/me', { credentials: 'include' })
      const data = await res.json()
      if (data.success && data.user) {
        setCurrentUser(data.user)
        await fetchServerState(data.user.id)
        setSyncStatus('Profile restored from your account.')
      } else {
        setCurrentUser(null)
        setSyncStatus('')
      }
    } catch {
      setCurrentUser(null)
      setSyncStatus('Unable to connect to account sync.')
    }
  }

  useEffect(() => {
    const loaded = loadState()
    setState(loaded)
    setSelectedTemplate(resolveTemplateId(loaded.templateId))
    setOutputLanguage((loaded.outputLanguage || 'English') as 'English' | 'Spanish')
    fetchAuthState()
  }, [])

  useEffect(() => {
    const updateViewport = () => {
      const mobile = window.innerWidth < 900
      setIsMobile(mobile)
      if (!mobile) setSidebarOpen(false)
    }
    updateViewport()
    window.addEventListener('resize', updateViewport)
    return () => window.removeEventListener('resize', updateViewport)
  }, [])

  const saveToServer = async (s: AppState, userId?: string) => {
    const activeUserId = userId || currentUserRef.current?.id
    if (!activeUserId) return
    try {
      await fetch('/api/profile', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: s.profile,
          stats: s.stats,
          history: s.history,
          templateId: resolveTemplateId(s.templateId || selectedTemplate || 'modern'),
          outputLanguage: s.outputLanguage || outputLanguage,
        }),
      })
    } catch {
      // fail silently, keep local copy
    }
  }

  const save = (s: AppState) => {
    const nextState: AppState = {
      ...s,
      templateId: resolveTemplateId(s.templateId || selectedTemplate || 'modern'),
      outputLanguage: s.outputLanguage || outputLanguage || 'English',
    }
    setState(nextState)
    saveState(nextState)
    void saveToServer(nextState)
  }

  const updateProfile = (p: Partial<UserProfile>) => save({ ...state, profile: { ...state.profile, ...p } })
  const updateAppState = (patch: Partial<AppState>) => save({ ...state, ...patch })
  const updateTemplateSelection = (templateId: string) => {
    const normalizedTemplateId = resolveTemplateId(templateId)
    setSelectedTemplate(normalizedTemplateId)
    save({ ...state, templateId: normalizedTemplateId })
  }

  const shouldSaveLocalStateToServer = (s: AppState) => {
    return hasMeaningfulProfile(s.profile) || s.history.length > 0
  }

  const authRequest = async (mode: 'login' | 'signup') => {
    setAuthLoading(true)
    setAuthStatus('')
    try {
      const payload = { email: authEmail.trim().toLowerCase(), password: authPassword }
      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()

      if (!data.success) {
        if (mode === 'signup' && data.error === 'User already exists') {
          setAuthStatus('This email already has an account. Please use Login instead.')
          return
        }
        setAuthStatus(data.error || 'Unable to authenticate')
        return
      }

      if (data.user) {
        setCurrentUser(data.user)
        setAuthModal(null)
        setAuthEmail('')
        setAuthPassword('')
        setAuthStatus('')
        setSyncStatus('Signing in and syncing profile...')
        await fetchServerState(data.user.id)
        if (shouldSaveLocalStateToServer(stateRef.current)) {
          await saveToServer(stateRef.current, data.user.id)
        }
        setSyncStatus('Profile restored from your account.')
      }
    } catch (error) {
      setAuthStatus(error instanceof Error ? error.message : 'Authentication failed')
    } finally {
      setAuthLoading(false)
    }
  }

  const logout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
    } catch {
      // ignore
    }
    setCurrentUser(null)
    setServerHistory([])
  }
  const updateOutputLanguage = (language: 'English' | 'Spanish') => {
    setOutputLanguage(language)
    save({ ...state, outputLanguage: language })
  }

  const strength = calcProfileStrength(state.profile)
  const effectiveTemplateId = resolveTemplateId(currentCV?.templateId || selectedTemplate || state.templateId || 'modern')
  const responsiveStatsGrid = isMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))'
  const responsiveSplitGrid = isMobile ? '1fr' : '1.4fr 1fr'
  const responsiveTwoColGrid = isMobile ? '1fr' : '1fr 1fr'
  const responsiveThreeColGrid = isMobile ? '1fr' : '1fr 1fr 1fr'
  const responsiveTemplateGrid = isMobile ? '1fr' : 'repeat(3, 1fr)'

  // ── Job fetch ──
  const fetchJob = async () => {
    if (!jobUrl) return
    setFetchingUrl(true)
    try {
      const res = await fetch('/api/fetch-job', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: jobUrl }) })
      const data = await res.json()
      if (data.description) setJobText(data.description)
      if (data.company) setJobCompany(data.company)
      if (data.role) setJobRole(data.role)
    } catch { setGenStatus('Could not auto-fetch. Paste the job text manually.') }
    setFetchingUrl(false)
  }

  // ── Generate CV ──
  const generate = async () => {
    if (!currentUser) { alert('Please sign in first to generate a CV.'); setAuthModal('login'); return }
    if (!jobText.trim()) { alert('Paste the job description first.'); return }
    if (!state.profile.name) { setGenStatus('Primero completá tu nombre en el Perfil (paso 1) — el CV se arma con tus datos reales.'); setScreen('profile'); return }
    if (!jobText.trim()) { setGenStatus('Falta la descripción del puesto: pegala abajo, o tocá Fetch con el link.'); return }
    setGenerating(true); setCurrentCV(null); setGenStatus('Analyzing job requirements...')
    try {
      setGenStatus('Fine-tuning your CV for this role...')
      const profileText = buildProfileText(state.profile)
      const res = await fetch('/api/generate', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profileText, jobText, company: jobCompany, role: jobRole, jobUrl, language: outputLanguage }) })
      const data = await res.json()
      if (!data.success) throw new Error(data.error || 'Generation failed')
      const cv: GeneratedCV = {
        id: uid(),
        role: jobRole || 'Role',
        company: jobCompany || 'Company',
        jobUrl,
        generatedAt: new Date().toLocaleString(),
        atsScore: data.cvData.atsScore || 80,
        matchedKeywords: data.cvData.matchedKeywords || [],
        timeSavedMinutes: 45,
        cvData: data.cvData,
        templateId: resolveTemplateId(selectedTemplate),
      }
      setTailoringNotes(data.cvData.tailoringNotes || '')
      setCurrentCV(cv)
      setCvTab('preview')
      const newHistory = [cv, ...state.history].slice(0, 50)
      save({
        ...state,
        history: newHistory,
        stats: { ...state.stats, cvsGenerated: state.stats.cvsGenerated + 1, jobsAnalyzed: state.stats.jobsAnalyzed + 1, totalTimeSaved: state.stats.totalTimeSaved + 45 },
        templateId: resolveTemplateId(selectedTemplate),
        outputLanguage,
      })
      setGenStatus('done')
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Unknown error'
      setGenStatus('Error: ' + msg)
    }
    setGenerating(false)
  }

  // Create CV desde el deck: los jobs del pool vienen SIN descripción (harvest
  // title-only). Este helper la trae al vuelo del ATS público — gratis, sin IA.
  async function openCreateCV(job: JobListing) {
    setJobCompany(job.company || ''); setJobRole(job.title || ''); setJobUrl(job.url || '')
    setScreen('generate')
    if (job.description && job.description.trim().length > 60) { setJobText(job.description); return }
    setJobText('Cargando la descripción del puesto…')
    try {
      const r = await fetch('/api/job-detail?url=' + encodeURIComponent(job.url), { credentials: 'include' })
      const d = await r.json()
      setJobText(d && d.description ? d.description : '')
    } catch { setJobText('') }
  }

  // ── CV text ──
  const buildRawText = (cv: GeneratedCV) => {
    const templateId = resolveTemplateId(cv.templateId || selectedTemplate || state.templateId || 'modern')
    return renderCV(state.profile, cv.cvData, templateId)
  }

  // ── Upload CV text ──
  const handleCVUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => { updateProfile({ uploadedCVText: ev.target?.result as string }); setShowUploadCV(false) }
    reader.readAsText(file)
  }

  // ─── RENDER ────────────────────────────────────────────────────
  return (
    <div style={{ minHeight: '100vh', maxWidth: '100%', overflowX: 'hidden' }}>
      <FlowShell screen={screen} onNav={(s) => { setScreen(s); if (s === 'jobs' && jobsList.length === 0) loadJobs() }} currentUser={currentUser} logout={logout} setAuthModal={setAuthModal} syncStatus={syncStatus} stats={state.stats} onOpenSurvey={() => setSurveyOpen(true)} />

      {/* Main — mismo diseño centrado en móvil y desktop */}
      <main style={{ margin: '0 auto', padding: isMobile ? '18px 14px 40px' : '26px 24px 48px', maxWidth: 900, width: '100%', overflowX: 'hidden' }}>
        <div key={screen} className="screen-in">

        {/* ── HOME ── */}
        {screen === 'home' && (
          <HomeFlow
            strength={strength}
            jobsLeft={jobsList.filter((j) => !jobStatusMap[String(j.url || j.title || '')]).length}
            savedCount={Object.values(jobStatusMap).filter((v) => v === 'saved').length}
            appliedCount={Object.values(jobStatusMap).filter((v) => v === 'applied').length}
            cvsGenerated={state.stats.cvsGenerated}
            hasSurvey={!!state.profile.jobSurvey}
            setScreen={(s) => { setScreen(s); if (s === 'jobs' && jobsList.length === 0) loadJobs() }}
            onOpenSurvey={() => setSurveyOpen(true)}
          />
        )}

        {/* ── PROFILE ── */}
        {screen === 'profile' && (
          <ProfileTab profile={state.profile} updateProfile={updateProfile} skillInput={skillInput} setSkillInput={setSkillInput} openModal={openModal} onCVUpload={handleCVUpload} setScreen={setScreen} isMobile={isMobile} />
        )}

        {/* ── GENERATE ── */}
        {screen === 'generate' && (
          <GenerateTab profile={state.profile} jobUrl={jobUrl} setJobUrl={setJobUrl} jobText={jobText} setJobText={setJobText} jobCompany={jobCompany} setJobCompany={setJobCompany} jobRole={jobRole} setJobRole={setJobRole} fetchingUrl={fetchingUrl} fetchJob={fetchJob} generate={generate} generating={generating} genStatus={genStatus} currentCV={currentCV} outputLanguage={outputLanguage} updateOutputLanguage={updateOutputLanguage} selectedTemplate={selectedTemplate} updateTemplateSelection={updateTemplateSelection} cvTab={cvTab} setCvTab={setCvTab} tailoringNotes={tailoringNotes} effectiveTemplateId={effectiveTemplateId} previewRef={previewRef} buildRawText={buildRawText} isMobile={isMobile} />
        )}

        {/* ── HISTORY ── */}
        {/* ── JOBS ── */}
        {screen === 'jobs' && (
          <JobsTab jobsList={jobsList} jobsLoading={jobsLoading} jobsError={jobsError} jobsSources={jobsSources} matching={matching} matchProgress={matchProgress} jobsPage={jobsPage} setJobsPage={setJobsPage} expandedJob={expandedJob} setExpandedJob={setExpandedJob} jobView={jobView} setJobView={setJobView} jobStatusMap={jobStatusMap} markJob={markJob} searchPrefs={searchPrefs} setSearchPrefs={setSearchPrefs} loadJobs={() => loadJobs()} scoreMatches={scoreMatches} exportApplyList={exportApplyList} onImportJobs={importCrJobs} onCreateCV={openCreateCV} />
        )}

        {/* ── SETTINGS ── */}
        {screen === 'settings' && (
          <SettingsTab searchPrefs={searchPrefs} setSearchPrefs={setSearchPrefs} autoPickRoles={autoPickRoles} rolesLoading={rolesLoading} onSave={() => { try { window.localStorage.setItem('damieli_search_prefs', JSON.stringify(searchPrefs)) } catch { /* ignore */ } setScreen('jobs'); loadJobs(searchPrefs) }} />
        )}

        {screen === 'history' && (
          <HistoryTab history={state.history} stats={state.stats} profile={state.profile} serverHistory={serverHistory} isMobile={isMobile} effectiveTemplateId={effectiveTemplateId} onView={(h) => { setCurrentCV(h); setScreen('generate') }} onRefreshServer={() => fetchServerState()} savedJobs={savedJobs} jobStatusMap={jobStatusMap} onApplyOpen={(url) => { try { window.open(url, '_blank', 'noopener') } catch { /* ignore */ } }} onMark={(j, st) => markJob({ url: j.url, title: j.title, company: j.company, description: '', source: 'pool' } as JobListing, st)} onGenerateCV={(j) => openCreateCV({ url: j.url, title: j.title, company: j.company, description: j.description || '', source: 'pool' } as JobListing)} />
        )}
        </div>
      </main>

      {/* ── MODALS ── */}
      {(surveyOpen || (currentUser && !state.profile.jobSurvey && !surveySkip)) && (
        <SurveyModal
          onSkip={() => { setSurveySkip(true); setSurveyOpen(false); try { window.localStorage.setItem('damieli_survey_skip', '1') } catch { /* ignore */ } if (!jobsList.length && !jobsLoading) loadJobs() }}
          onSave={(s) => {
            updateProfile({ jobSurvey: s })
            const prefs = { ...searchPrefs, keywords: s.roles.join(', '), modality: s.modality === 'any' ? '' : s.modality, seniority: s.seniority, minSalary: s.minSalaryUSD || 0 }
            setSearchPrefs(prefs)
            try { window.localStorage.setItem('damieli_search_prefs', JSON.stringify(prefs)) } catch { /* ignore */ }
            setSurveyOpen(false)
            setScreen('jobs')
            loadJobs(prefs)
          }}
        />
      )}

      <AuthModal authModal={authModal} setAuthModal={setAuthModal} authEmail={authEmail} setAuthEmail={setAuthEmail} authPassword={authPassword} setAuthPassword={setAuthPassword} authStatus={authStatus} syncStatus={syncStatus} authLoading={authLoading} authRequest={authRequest} />

      <ProfileModals modal={modal} setModal={setModal} editIdx={editIdx} profile={state.profile} updateProfile={updateProfile} jobForm={jobForm} setJobForm={setJobForm} eduForm={eduForm} setEduForm={setEduForm} certForm={certForm} setCertForm={setCertForm} langForm={langForm} setLangForm={setLangForm} />
    </div>
  )
}
