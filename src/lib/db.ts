// Storage layer — Supabase (Postgres). Replaces the old throwaway SQLite file
// so users / profiles / history persist and sync across every device.
//
// Same exported functions and return shapes as before, so auth and the API
// routes keep working untouched. Server-only: uses the secret/service key,
// which never reaches the browser.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export interface UserRecord {
  id: string
  email: string
  passwordHash: string
  createdAt: string
}

let _client: SupabaseClient | null = null
function db(): SupabaseClient {
  if (_client) return _client
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || ''
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || ''
  if (!url || !key) {
    throw new Error('Supabase is not configured — set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment.')
  }
  _client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  return _client
}

const normEmail = (e: string) => String(e || '').trim().toLowerCase()

// Cheapest possible query that still counts as database activity, so the
// daily cron ping keeps the free-tier Supabase project from auto-pausing.
export async function pingDb(): Promise<boolean> {
  const { error } = await db().from('users').select('id', { count: 'exact', head: true }).limit(1)
  if (error) { console.error('pingDb error', error); return false }
  return true
}

export async function createUser(user: UserRecord) {
  const email = normEmail(user.email)
  const { data: existing, error: findErr } = await db().from('users').select('id').eq('email', email).limit(1)
  if (findErr) { console.error('createUser lookup error', findErr); throw new Error(findErr.message) }
  if (existing && existing.length) throw new Error('Email already in use')
  const { error } = await db().from('users').insert({
    id: user.id, email, passwordHash: user.passwordHash, createdAt: user.createdAt,
  })
  if (error) { console.error('createUser error', error); throw new Error(error.message) }
}

export async function findUsersByEmail(email: string): Promise<UserRecord[]> {
  try {
    const { data, error } = await db().from('users').select('*').eq('email', normEmail(email))
    if (error) { console.error('findUsersByEmail error', error); return [] }
    return (data || []) as UserRecord[]
  } catch (e) {
    console.error('findUsersByEmail error', e)
    return []
  }
}

export async function findUserByEmail(email: string) {
  const users = await findUsersByEmail(email)
  return users.length ? users[0] : null
}

export async function findUserById(id: string) {
  try {
    const { data, error } = await db().from('users').select('*').eq('id', id).limit(1)
    if (error) { console.error('findUserById error', error); return null }
    return data && data.length ? (data[0] as UserRecord) : null
  } catch (e) {
    console.error('findUserById error', e)
    return null
  }
}

export async function saveGeneratedCV(cv: any, userId: string) {
  try {
    // Ownership guard: ids can come from the client (history import), and the
    // upsert below would otherwise let anyone overwrite — and take over — a
    // row belonging to another user just by knowing its id.
    if (cv && cv.id) {
      const { data: existing } = await db().from('history').select('userId').eq('id', cv.id).limit(1)
      if (existing && existing.length && existing[0].userId !== userId) {
        console.error('saveGeneratedCV: refused cross-user overwrite')
        return
      }
    }
    const { error } = await db().from('history').upsert({
      id: cv.id,
      userId,
      role: cv.role || '',
      company: cv.company || '',
      jobUrl: cv.jobUrl || '',
      generatedAt: cv.generatedAt || '',
      atsScore: cv.atsScore || 0,
      matchedKeywords: cv.matchedKeywords || [],
      timeSavedMinutes: cv.timeSavedMinutes || 0,
      cvData: cv.cvData || {},
    }, { onConflict: 'id' })
    if (error) console.error('saveGeneratedCV error', error)
  } catch (e) {
    console.error('saveGeneratedCV error', e)
  }
}

export async function saveAppState(
  userId: string,
  state: { profile: any; stats: any; history?: any[]; templateId?: string; outputLanguage?: string },
) {
  try {
    const fullState = {
      profile: state.profile || {},
      stats: state.stats || {},
      history: state.history || [],
      templateId: state.templateId || 'modern',
      outputLanguage: state.outputLanguage || 'English',
    }
    // The whole state blob lives in `profile` (matches getAppState's contract).
    const { error } = await db().from('app_state').upsert({
      userId,
      profile: fullState,
      stats: state.stats || {},
      templateId: fullState.templateId,
      outputLanguage: fullState.outputLanguage,
    }, { onConflict: 'userId' })
    if (error) console.error('saveAppState error', error)
  } catch (e) {
    console.error('saveAppState error', e)
  }
}

export async function getAppState(userId: string) {
  try {
    const { data, error } = await db().from('app_state').select('*').eq('userId', userId).limit(1)
    if (error) { console.error('getAppState error', error); return null }
    if (!data || !data.length) return null
    const row: any = data[0]
    const parsed = row.profile // jsonb → already an object
    if (parsed && typeof parsed === 'object' && 'profile' in parsed) return parsed
    return {
      profile: parsed || {},
      stats: row.stats || {},
      history: [],
      templateId: row.templateId || 'modern',
      outputLanguage: row.outputLanguage || 'English',
    }
  } catch (e) {
    console.error('getAppState error', e)
    return null
  }
}

// ── Accumulating job pool ─────────────────────────────────────────────
// Boards only show their newest ~100 postings, so a live fetch is a snapshot.
// Every fetched job is also upserted here (keyed by URL); searches then merge
// the recent pool back in — the pool GROWS day by day instead of resetting.
// Table (create once in Supabase SQL editor — see supabase/job_pool.sql):
//   job_pool(url text primary key, source text, title text, company text,
//            description text, location text, "remoteType" text, eligibility text,
//            "salaryText" text, "postedAt" text, "firstSeen" timestamptz, "lastSeen" timestamptz)
export type PoolJob = {
  url: string; source: string; title: string; company: string; description: string
  location: string; remoteType: string; eligibility: string; salaryText: string | null; postedAt: string | null
}

export async function upsertJobPool(jobs: PoolJob[]): Promise<void> {
  if (!jobs.length) return
  try {
    const now = new Date().toISOString()
    const rows = jobs.map((j) => ({
      url: j.url, source: j.source, title: j.title, company: j.company,
      description: (j.description || '').slice(0, 4000), location: j.location || '',
      remoteType: j.remoteType || 'unknown', eligibility: j.eligibility || 'unknown',
      salaryText: j.salaryText || null, postedAt: j.postedAt || null, lastSeen: now,
    }))
    // onConflict updates lastSeen (and freshened fields); firstSeen keeps its
    // default from the first insert.
    const { error } = await db().from('job_pool').upsert(rows, { onConflict: 'url' })
    if (error) console.error('upsertJobPool error (table missing? run supabase/job_pool.sql)', error.message)
  } catch (e) {
    console.error('upsertJobPool error', e)
  }
}

export async function getPoolJobs(maxAgeDays = 30, limit = 1500): Promise<PoolJob[]> {
  try {
    const cutoff = new Date(Date.now() - maxAgeDays * 864e5).toISOString()
    const { data, error } = await db().from('job_pool').select('*').gte('lastSeen', cutoff).order('lastSeen', { ascending: false }).limit(limit)
    if (error) { console.error('getPoolJobs error (table missing? run supabase/job_pool.sql)', error.message); return [] }
    return (data || []) as PoolJob[]
  } catch (e) {
    console.error('getPoolJobs error', e)
    return []
  }
}

export async function prunePoolJobs(maxAgeDays = 30): Promise<void> {
  try {
    const cutoff = new Date(Date.now() - maxAgeDays * 864e5).toISOString()
    const { error } = await db().from('job_pool').delete().lt('lastSeen', cutoff)
    if (error) console.error('prunePoolJobs error', error.message)
  } catch (e) {
    console.error('prunePoolJobs error', e)
  }
}

// Purge rows whose URL points at a pay-to-apply platform (user denylist) —
// run by the daily harvest so banned domains never linger in the database.
export async function purgeBlockedPool(domains: string[]): Promise<void> {
  for (const d of domains) {
    try {
      const { error } = await db().from('job_pool').delete().like('url', `%${d}%`)
      if (error) console.error('purgeBlockedPool error', d, error.message)
    } catch (e) {
      console.error('purgeBlockedPool error', d, e)
    }
  }
}

// ── Apply queue — jobs the user asked DAMIELI to apply to. ────────────
export type ApplyItem = { id: string; userId: string; url: string; title: string; company: string; platform: string }

export async function enqueueApply(item: ApplyItem): Promise<{ ok: boolean; already?: boolean }> {
  try {
    // Dedupe: one queue row per user+url.
    const { data } = await db().from('apply_queue').select('id,status').eq('userId', item.userId).eq('url', item.url).limit(1)
    if (data && data.length) return { ok: true, already: true }
    const now = new Date().toISOString()
    const { error } = await db().from('apply_queue').insert({
      id: item.id, userId: item.userId, url: item.url, title: item.title, company: item.company,
      platform: item.platform, status: 'queued', createdAt: now, updatedAt: now,
    })
    if (error) { console.error('enqueueApply error (table missing? run supabase/apply_queue.sql)', error.message); return { ok: false } }
    return { ok: true }
  } catch (e) {
    console.error('enqueueApply error', e)
    return { ok: false }
  }
}

export async function listApplyQueue(userId: string): Promise<Array<{ id: string; url: string; title: string; company: string; platform: string; status: string; note: string | null; receiptUrl: string | null }>> {
  try {
    const { data, error } = await db().from('apply_queue').select('id,url,title,company,platform,status,note,receiptUrl').eq('userId', userId).order('createdAt', { ascending: false }).limit(100)
    if (error) { console.error('listApplyQueue error', error.message); return [] }
    return data || []
  } catch (e) {
    console.error('listApplyQueue error', e)
    return []
  }
}

// ── Daily usage caps (cost protection for the AI endpoints) ───────────
// Counted in Supabase so the cap holds across serverless instances. FAILS
// OPEN if the table is missing (run supabase/usage_daily.sql) — the app must
// never break because metering is unavailable; it just logs.
export async function bumpUsage(identity: string, kind: 'match' | 'generate' | 'roles' | 'fetch' | 'agent', limit: number): Promise<{ allowed: boolean; used: number }> {
  try {
    const day = new Date().toISOString().slice(0, 10)
    const { data, error } = await db().from('usage_daily').select('count').eq('identity', identity).eq('day', day).eq('kind', kind).limit(1)
    if (error) { console.error('bumpUsage read error (table missing? run supabase/usage_daily.sql)', error.message); return { allowed: true, used: 0 } }
    const used = data && data.length ? Number(data[0].count) || 0 : 0
    if (used >= limit) return { allowed: false, used }
    const { error: upErr } = await db().from('usage_daily').upsert({ identity, day, kind, count: used + 1 }, { onConflict: 'identity,day,kind' })
    if (upErr) console.error('bumpUsage write error', upErr.message)
    return { allowed: true, used: used + 1 }
  } catch (e) {
    console.error('bumpUsage error', e)
    return { allowed: true, used: 0 }
  }
}

export async function getPoolCount(): Promise<number> {
  try {
    const { count, error } = await db().from('job_pool').select('url', { count: 'exact', head: true })
    if (error) return 0
    return count || 0
  } catch { return 0 }
}

// ── Admin (owner-only) aggregates — used by /api/admin/stats. ─────────
// Never select passwordHash here: these rows travel to the browser.
export async function adminListUsers(): Promise<Array<{ id: string; email: string; createdAt: string }>> {
  const { data, error } = await db().from('users').select('id,email,createdAt').order('createdAt', { ascending: false })
  if (error) { console.error('adminListUsers error', error); return [] }
  return data || []
}

export async function adminListStates(): Promise<Array<{ userId: string; profile: unknown; stats: unknown }>> {
  const { data, error } = await db().from('app_state').select('userId,profile,stats')
  if (error) { console.error('adminListStates error', error); return [] }
  return data || []
}

export async function adminListHistory(): Promise<Array<{ id: string; userId: string; role: string; company: string; generatedAt: string; atsScore: number }>> {
  const { data, error } = await db().from('history').select('id,userId,role,company,generatedAt,atsScore').order('generatedAt', { ascending: false }).limit(100)
  if (error) { console.error('adminListHistory error', error); return [] }
  return data || []
}

export async function getHistory(userId: string) {
  try {
    const { data, error } = await db().from('history').select('*').eq('userId', userId).order('generatedAt', { ascending: false })
    if (error) { console.error('getHistory error', error); return [] }
    return (data || []).map((item: any) => ({
      ...item,
      matchedKeywords: Array.isArray(item.matchedKeywords) ? item.matchedKeywords : (item.matchedKeywords || []),
      cvData: item.cvData || {},
    }))
  } catch (e) {
    console.error('getHistory error', e)
    return []
  }
}

// ── Apply-agent (worker) queue operations — see PLAN.md "Contratos" ────

export interface ClaimedApplyItem {
  id: string; userId: string; url: string; title: string; company: string; platform: string
}

// Recovery: claimed/filling items older than STALE_CLAIM_MINUTES go back to
// queued (the worker died mid-job). Called inside the worker /next endpoint.
export async function recoverStaleClaims(staleMinutes: number): Promise<number> {
  try {
    const cutoff = new Date(Date.now() - staleMinutes * 60_000).toISOString()
    const { data, error } = await db().from('apply_queue')
      .update({ status: 'queued', claimedAt: null, updatedAt: new Date().toISOString() })
      .in('status', ['claimed', 'filling'])
      .lt('claimedAt', cutoff)
      .select('id')
    if (error) { console.error('recoverStaleClaims error', error.message); return 0 }
    return (data || []).length
  } catch (e) {
    console.error('recoverStaleClaims error', e)
    return 0
  }
}

// Atomic claim of the oldest queued item. The UPDATE is guarded by
// `status='queued'`, so if two workers race, exactly one wins (the loser's
// update touches 0 rows and it moves on to the next candidate).
export async function claimNextApply(): Promise<ClaimedApplyItem | null> {
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: cand, error } = await db().from('apply_queue')
        .select('id,userId,url,title,company,platform')
        .eq('status', 'queued')
        .order('createdAt', { ascending: true })
        .limit(1)
      if (error) { console.error('claimNextApply select error', error.message); return null }
      if (!cand || !cand.length) return null
      const item = cand[0] as ClaimedApplyItem
      const now = new Date().toISOString()
      const { data: won, error: updErr } = await db().from('apply_queue')
        .update({ status: 'claimed', claimedAt: now, updatedAt: now })
        .eq('id', item.id)
        .eq('status', 'queued')
        .select('id')
      if (updErr) { console.error('claimNextApply update error', updErr.message); return null }
      if (won && won.length) return item
      // Lost the race for this item — try the next oldest.
    }
    return null
  } catch (e) {
    console.error('claimNextApply error', e)
    return null
  }
}

export async function getApplyItem(id: string): Promise<{ id: string; userId: string; status: string } | null> {
  try {
    const { data, error } = await db().from('apply_queue').select('id,userId,status').eq('id', id).limit(1)
    if (error) { console.error('getApplyItem error', error.message); return null }
    return data && data.length ? (data[0] as { id: string; userId: string; status: string }) : null
  } catch (e) {
    console.error('getApplyItem error', e)
    return null
  }
}

// Guarded transition: UPDATE only where the row is still in `fromStatus`.
// Returns false if someone else moved it first (caller answers 409).
export async function setApplyStatus(
  id: string,
  fromStatus: string,
  toStatus: string,
  extra: { note?: string; receiptUrl?: string; unanswered?: string[] } = {},
): Promise<boolean> {
  try {
    const patch: Record<string, unknown> = { status: toStatus, updatedAt: new Date().toISOString() }
    if (extra.note !== undefined) patch.note = String(extra.note).slice(0, 2000)
    if (extra.receiptUrl !== undefined) patch.receiptUrl = String(extra.receiptUrl).slice(0, 500)
    if (extra.unanswered !== undefined) patch.unanswered = extra.unanswered
    if (toStatus === 'queued') patch.claimedAt = null
    const { data, error } = await db().from('apply_queue')
      .update(patch).eq('id', id).eq('status', fromStatus).select('id')
    if (error) { console.error('setApplyStatus error', error.message); return false }
    return !!(data && data.length)
  } catch (e) {
    console.error('setApplyStatus error', e)
    return false
  }
}
