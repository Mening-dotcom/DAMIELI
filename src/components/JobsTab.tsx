'use client'
import React from 'react'
import { ScoreBadge, EligibilityBadge } from './JobBadges'
import { primaryBtnStyle } from './ui'
import { SearchPrefs } from './SettingsTab'
import { JobListing } from '@/lib/types'
import { applyPlatform, isOneClickApply } from '@/lib/applyPlatform'

const JOBS_PER_PAGE = 8

// "⚡ Prep apply" — enqueues the job for the local agent, which fills the form
// and STOPS at ready_to_submit; the human reviews and presses Submit (PLAN.md).
// Shown only on no-account platforms (Greenhouse / Lever / Ashby).
function PrepApplyButton({ job }: { job: JobListing }) {
  const [st, setSt] = React.useState<'idle' | 'busy' | 'queued' | 'error'>('idle')
  if (!isOneClickApply(job.url)) return null
  const click = async () => {
    setSt('busy')
    try {
      const res = await fetch('/api/apply', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: job.url, title: job.title, company: job.company }),
      })
      setSt(res.ok ? 'queued' : 'error')
    } catch { setSt('error') }
  }
  const label = st === 'busy' ? 'Queuing…' : st === 'queued' ? '✓ Queued — fills & pauses for you' : st === 'error' ? '⚠ Retry (sign in?)' : '⚡ Prep apply (you submit)'
  return (
    <button onClick={click} disabled={st === 'busy' || st === 'queued'}
      title="DAMIELI's agent fills the application form with your profile and CV, then waits for YOU to review and submit. Nothing is sent without you."
      style={{ padding: '9px 14px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: st === 'queued' ? 'default' : 'pointer', border: '1px solid #4a2c14', background: st === 'queued' ? '#102418' : 'linear-gradient(90deg,#2a1a10,#2a1a10)', color: st === 'queued' ? '#4ade80' : st === 'error' ? '#f87171' : '#c2410c' }}>
      {label}
    </button>
  )
}

export function JobsTab({ jobsList, jobsLoading, jobsError, jobsSources, matching, matchProgress, jobsPage, setJobsPage, expandedJob, setExpandedJob, jobView, setJobView, jobStatusMap, markJob, searchPrefs, setSearchPrefs, loadJobs, scoreMatches, exportApplyList, onImportJobs, onCreateCV }: {
  jobsList: JobListing[]
  jobsLoading: boolean
  jobsError: string
  jobsSources: number
  matching: boolean
  matchProgress: string
  jobsPage: number
  setJobsPage: (n: number) => void
  expandedJob: number | null
  setExpandedJob: (n: number | null) => void
  jobView: 'all' | 'saved' | 'applied' | 'hidden'
  setJobView: (v: 'all' | 'saved' | 'applied' | 'hidden') => void
  jobStatusMap: Record<string, string>
  markJob: (job: JobListing, status: 'saved' | 'applied' | 'hidden') => void
  searchPrefs: SearchPrefs
  setSearchPrefs: (p: SearchPrefs) => void
  loadJobs: () => void
  scoreMatches: () => void
  exportApplyList: () => void
  onImportJobs: (e: React.ChangeEvent<HTMLInputElement>) => void
  onCreateCV: (job: JobListing) => void
}) {
          // Vista UNO POR UNO (estilo apply.ai): una carta a la vez, enfocada.
          const [deck, setDeck] = React.useState<boolean>(() => { try { return window.localStorage.getItem('damieli_deck_mode') !== 'off' } catch { return true } })
          const [deckIdx, setDeckIdx] = React.useState(0)
          const [dragX, setDragX] = React.useState(0)
          const [flyX, setFlyX] = React.useState(0) // 1/-1 mientras la carta vuela fuera
          const [lastOpened, setLastOpened] = React.useState<{ title: string; url: string } | null>(null)
          const dragStart = React.useRef<number | null>(null)
          const pagerBtn = (active: boolean): React.CSSProperties => ({ minWidth: 34, padding: '7px 10px', borderRadius: 8, border: '1px solid ' + (active ? '#ea580c' : '#3f2a1a'), background: active ? '#ea580c' : '#ffffff', color: active ? '#ffffff' : '#f2e7da', fontSize: 12, fontWeight: 600, cursor: 'pointer' })
          const statusBtn = (active: boolean): React.CSSProperties => ({ padding: '9px 12px', borderRadius: 10, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: '1px solid ' + (active ? '#ea580c' : '#3a2416'), background: active ? '#2a1a10' : '#ffffff', color: active ? '#ea580c' : '#b49a85' })
          const statusOf = (j: JobListing) => jobStatusMap[String(j.url || j.title || '')]
          // "all" shows everything EXCEPT jobs you've hidden; the other tabs show
          // exactly that status (saved / applied / hidden).
          let viewed = jobView === 'all' ? jobsList.filter((j) => statusOf(j) !== 'hidden') : jobsList.filter((j) => statusOf(j) === jobView)
          // PRODUCT PRINCIPLE: by default DAMIELI offers only DIRECT-APPLY jobs
          // (supported ATS platforms — the agent can fill those forms).
          const directOnly = searchPrefs.directOnly !== false
          if (directOnly && jobView === 'all') viewed = viewed.filter((j) => applyPlatform(j.url))
          // In the main view, drop roles you can't apply to from Costa Rica.
          // After Smart match we use the AI's real verdict (aiEligible === 'no');
          // before that we fall back to the weak keyword guess. Toggle off for a
          // US citizen (e.g. Nicole).
          const applyFilterOn = searchPrefs.onlyApplyable && jobView === 'all'
          const notApplyable = (j: JobListing) => (j.aiEligible ? j.aiEligible === 'no' : j.eligibility === 'us_only' || j.eligibility === 'restricted')
          const hiddenUsOnly = applyFilterOn ? viewed.filter(notApplyable).length : 0
          if (applyFilterOn) viewed = viewed.filter((j) => !notApplyable(j))
          const totalPages = Math.max(1, Math.ceil(viewed.length / JOBS_PER_PAGE))
          const page = Math.min(jobsPage, totalPages)
          const pageJobs = viewed.slice((page - 1) * JOBS_PER_PAGE, page * JOBS_PER_PAGE)
          return (
          <div>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
              <div>
                <h1 style={{ fontFamily: 'Syne', fontSize: 26, fontWeight: 800, margin: 0, color: '#ff9d4d' }}>Jobs for you</h1>
                <p style={{ color: '#cbb49c', margin: '6px 0 0', fontSize: 14 }}>
                  {jobsLoading
                    ? 'Searching…'
                    : jobsError
                      ? <span style={{ color: '#ef4444' }}>Error: {jobsError}</span>
                      : <><strong>{viewed.length}</strong> {jobView === 'all' ? 'you can apply to' : jobView} — from <strong>{jobsSources}</strong> sites.{jobView === 'all' && hiddenUsOnly > 0 ? ` ${hiddenUsOnly} US-only tucked away.` : ''} {deck && jobView === 'all' ? <>Decidí cada uno: <strong>✗ descartar</strong> o <strong>⚡ aplicar</strong> — lo decidido no vuelve.</> : <>Hit <strong>⭐ Smart match</strong> to rank by fit.</>}</>}
                </p>
              </div>
              {!(deck && jobView === 'all') && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button onClick={scoreMatches} disabled={matching || jobsLoading || !jobsList.length} style={{ ...primaryBtnStyle, background: 'linear-gradient(135deg,#ea580c,#ff6b00)', color: '#ffffff', boxShadow: 'none', opacity: matching || jobsLoading || !jobsList.length ? 0.6 : 1 }}>{matching ? `⏳ Matching… ${matchProgress}` : '⭐ Smart match'}</button>
                <button onClick={() => loadJobs()} disabled={jobsLoading || matching} style={{ ...primaryBtnStyle, opacity: jobsLoading || matching ? 0.6 : 1 }}>↻ Refresh</button>
                <button onClick={exportApplyList} disabled={!jobsList.length || matching} title="Download your Saved jobs as jobs.json for the Apply Assistant" style={{ ...primaryBtnStyle, background: '#211610', color: '#ea580c', border: '1px solid #fed7aa', boxShadow: 'none', opacity: !jobsList.length || matching ? 0.6 : 1 }}>⤓ Export apply list</button>
                <label title="Add the Costa-Rica jobs scraped by the local Apply Assistant (jobs.json) so they get AI-scored here" style={{ ...primaryBtnStyle, background: '#211610', color: '#4ade80', border: '1px solid #1d4a2d', boxShadow: 'none', cursor: 'pointer', opacity: matching ? 0.6 : 1 }}>
                  ⤒ Import CR jobs
                  <input type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={onImportJobs} disabled={matching} />
                </label>
              </div>}
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              {(['all', 'saved', 'applied', 'hidden'] as const).map((v) => (
                <button key={v} onClick={() => { setJobView(v); setJobsPage(1); setExpandedJob(null) }} style={{ padding: '6px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', textTransform: 'capitalize', border: '1px solid ' + (jobView === v ? '#ea580c' : '#3a2416'), background: jobView === v ? '#ea580c' : '#ffffff', color: jobView === v ? '#ffffff' : '#cbb49c' }}>{v}</button>
              ))}
              <div style={{ width: 1, height: 20, background: '#3a2416', margin: '0 2px' }} />
              <button onClick={() => { const v = !deck; setDeck(v); try { window.localStorage.setItem('damieli_deck_mode', v ? 'on' : 'off') } catch { /* ignore */ } }} style={{ padding: '6px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: '1px solid ' + (deck ? '#ff6b00' : '#3a2416'), background: deck ? '#2a1a10' : '#ffffff', color: deck ? '#c2410c' : '#cbb49c' }}>{deck ? '🃏 Uno por uno' : '≡ Lista'}</button>
              <button
                onClick={() => { const next = { ...searchPrefs, onlyApplyable: !searchPrefs.onlyApplyable }; setSearchPrefs(next); setJobsPage(1); try { window.localStorage.setItem('damieli_search_prefs', JSON.stringify(next)) } catch { /* ignore */ } }}
                title="Hide jobs that require US work authorization. Turn off if you can legally work in the US."
                style={{ padding: '6px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: '1px solid ' + (searchPrefs.onlyApplyable ? '#16a34a' : '#3a2416'), background: searchPrefs.onlyApplyable ? '#12301c' : '#ffffff', color: searchPrefs.onlyApplyable ? '#4ade80' : '#cbb49c' }}
              >🌎 Apply from Costa Rica {searchPrefs.onlyApplyable ? 'ON' : 'OFF'}</button>
              <button
                onClick={() => { const next = { ...searchPrefs, directOnly: searchPrefs.directOnly === false ? true : false }; setSearchPrefs(next); setJobsPage(1); try { window.localStorage.setItem('damieli_search_prefs', JSON.stringify(next)) } catch { /* ignore */ } }}
                title="Only jobs on supported ATS platforms (Greenhouse, Lever, Ashby, SmartRecruiters, Amazon) — the ones DAMIELI can apply to directly."
                style={{ padding: '6px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: '1px solid ' + (searchPrefs.directOnly !== false ? '#ff6b00' : '#3a2416'), background: searchPrefs.directOnly !== false ? '#33200f' : '#ffffff', color: searchPrefs.directOnly !== false ? '#c2410c' : '#cbb49c' }}
              >⚡ Direct apply {searchPrefs.directOnly !== false ? 'ON' : 'OFF'}</button>
              {searchPrefs.onlyApplyable && hiddenUsOnly > 0 && (
                <span style={{ fontSize: 12, color: '#b49a85' }}>{hiddenUsOnly} US-only hidden</span>
              )}
            </div>

            {matching && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#2a1a10', border: '1px solid #fed7aa', borderRadius: 12, padding: '12px 16px', marginBottom: 12, fontSize: 13, color: '#ea580c', fontWeight: 600 }}>
                <span style={{ width: 14, height: 14, border: '2px solid #fed7aa', borderTopColor: '#ea580c', borderRadius: '50%', animation: 'spin 0.7s linear infinite', display: 'inline-block', flexShrink: 0 }} />
                Smart match running — batch {matchProgress}. Scores appear on each job as they finish; the list re-sorts by best fit when done.
              </div>
            )}
            {deck && jobView === 'all' ? (() => {
              if (jobsLoading) return (
                <div className="card-in" style={{ maxWidth: 680, margin: '0 auto', border: '1px solid #f1e5d8', borderRadius: 16, padding: '44px 22px', background: '#211610', textAlign: 'center' }}>
                  <span style={{ width: 26, height: 26, border: '3px solid #4a2c14', borderTopColor: '#ea580c', borderRadius: '50%', animation: 'spin 0.7s linear infinite', display: 'inline-block' }} />
                  <div style={{ marginTop: 14, fontWeight: 700, color: '#ff9d4d', fontSize: 15 }}>Buscando tus trabajos…</div>
                  <div style={{ marginTop: 4, fontSize: 13, color: '#b49a85' }}>~20 segundos la primera vez. Revisamos 240 empresas.</div>
                </div>
              )
              if (jobsError) return (
                <div className="card-in" style={{ maxWidth: 680, margin: '0 auto', border: '1px solid #5b1f1f', borderRadius: 16, padding: '30px 22px', background: '#211610', textAlign: 'center' }}>
                  <div style={{ fontWeight: 700, color: '#f87171', fontSize: 15 }}>No se pudo cargar</div>
                  <div style={{ margin: '6px 0 14px', fontSize: 13, color: '#b49a85' }}>{jobsError}</div>
                  <button onClick={() => loadJobs()} style={primaryBtnStyle}>↻ Reintentar</button>
                </div>
              )
              if (!jobsList.length) return (
                <div className="card-in" style={{ maxWidth: 680, margin: '0 auto', border: '1px solid #f1e5d8', borderRadius: 16, padding: '30px 22px', background: '#211610', textAlign: 'center' }}>
                  <div style={{ fontWeight: 700, color: '#ff9d4d', fontSize: 15 }}>Aún no hay trabajos cargados</div>
                  <button onClick={() => loadJobs()} style={{ ...primaryBtnStyle, marginTop: 12 }}>Buscar trabajos</button>
                </div>
              )
              return (() => {
              const deckJobs = viewed.filter((j) => !statusOf(j)) // solo sin decidir
              const i = Math.min(deckIdx, Math.max(0, deckJobs.length - 1))
              const job = deckJobs[i]
              if (!job) return <p style={{ color: '#b49a85', textAlign: 'center' }}>No hay más trabajos con tus filtros — ajustá la encuesta en Settings o dale ↻ Refresh.</p>
              const goNext = () => setDeckIdx(Math.min(i + 1, Math.max(0, deckJobs.length - 1)))
              const goPrev = () => setDeckIdx(Math.max(0, i - 1))
              // Swipe derecha (decisión Steven 2026-12-24): por ahora ABRE el job en
              // una pestaña para aplicar YA — no se encola (la cola solo sirve cuando
              // el agente está corriendo). Cuando el agente viva 24/7, esto vuelve a encolar.
              const rightSwipe = () => {
                try { window.open(job.url, '_blank', 'noopener') } catch { /* ignore */ }
                setLastOpened({ title: job.title, url: job.url }) // el movil bloquea window.open tras un drag → banner con link real
                markJob(job, 'saved')
              }
              const navBtn: React.CSSProperties = { padding: '9px 16px', borderRadius: 10, border: '1px solid #3f2a1a', background: '#211610', color: '#dcc9b4', fontSize: 13, fontWeight: 600, cursor: 'pointer' }
              return (
                <div style={{ maxWidth: 680, margin: '0 auto' }}>
                  {lastOpened && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 12, background: '#102418', border: '1px solid #1d4a2d', marginBottom: 10 }}>
                      <span style={{ fontSize: 13, color: '#4ade80', fontWeight: 600, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>★ Guardado: {lastOpened.title}</span>
                      <a href={lastOpened.url} target="_blank" rel="noopener noreferrer" onClick={() => setLastOpened(null)} style={{ fontSize: 13, fontWeight: 800, color: '#ffffff', background: '#4ade80', padding: '8px 12px', borderRadius: 10, textDecoration: 'none', whiteSpace: 'nowrap' }}>Abrir para aplicar ↗</a>
                      <button onClick={() => setLastOpened(null)} style={{ border: 'none', background: 'transparent', color: '#b49a85', cursor: 'pointer', fontSize: 15 }}>✕</button>
                    </div>
                  )}
                  <div style={{ textAlign: 'center', fontSize: 12, fontWeight: 700, color: '#b49a85', marginBottom: 6 }}>{i + 1} de {deckJobs.length}{i > 0 && i % 10 === 0 ? ' · 🔥 ¡' + i + ' revisados, seguí así!' : ''} <span style={{ fontWeight: 500 }}>· deslizá → aplicar · ← descartar</span></div>
                  <div style={{ height: 5, borderRadius: 999, background: '#2f1d12', marginBottom: 12, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${Math.round(((i + 1) / Math.max(1, deckJobs.length)) * 100)}%`, background: 'linear-gradient(90deg,#ea580c,#ff6b00)', borderRadius: 999, transition: 'width 0.25s ease' }} />
                  </div>
                  <div
                    onPointerDown={(e) => { const t = e.target as HTMLElement; if (t && t.closest('button, a, select, input, textarea')) return; /* los botones tienen prioridad: capturar aqui se tragaba sus clicks */ dragStart.current = e.clientX; try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch { /* ignore */ } }}
                    onPointerMove={(e) => { if (dragStart.current !== null) setDragX(e.clientX - dragStart.current) }}
                    onPointerUp={() => { const dx = dragX; dragStart.current = null; if (dx < -90 || dx > 90) { setFlyX(dx > 0 ? 1 : -1); window.setTimeout(() => { if (dx > 90) rightSwipe(); else markJob(job, 'hidden'); setFlyX(0); setDragX(0) }, 240) } else setDragX(0) }}
                    onPointerCancel={() => { dragStart.current = null; setDragX(0) }}
                    key={job.url} className="card-in" style={{ position: 'relative', touchAction: 'pan-y', userSelect: 'none', cursor: 'grab', transform: flyX ? `translateX(${flyX * 130}%) rotate(${flyX * 18}deg)` : `translateX(${dragX}px) rotate(${dragX / 22}deg)`, opacity: flyX ? 0 : 1, transition: dragStart.current !== null ? 'none' : 'transform 0.26s cubic-bezier(.22,1,.36,1), opacity 0.24s ease', border: '1px solid rgba(0,0,0,0.08)', borderRadius: 16, padding: 22, background: '#211610', boxShadow: '0 10px 34px rgba(0,0,0,0.10)' }}>
                    {dragX < -20 && <div style={{ position: 'absolute', top: 16, right: 18, fontFamily: 'Syne', fontSize: 26, fontWeight: 800, color: '#f87171', border: '3px solid #f87171', borderRadius: 10, padding: '2px 12px', transform: 'rotate(10deg)', opacity: Math.min(1, -dragX / 110), pointerEvents: 'none' }}>✗ NO</div>}
                    {dragX > 20 && <div style={{ position: 'absolute', top: 16, left: 18, fontFamily: 'Syne', fontSize: 26, fontWeight: 800, color: '#4ade80', border: '3px solid #4ade80', borderRadius: 10, padding: '2px 12px', transform: 'rotate(-10deg)', opacity: Math.min(1, dragX / 110), pointerEvents: 'none' }}>→ APLICAR</div>}
                    <div style={{ fontWeight: 800, fontSize: 19, color: '#f2e7da', fontFamily: 'Syne' }}>{job.title}</div>
                    <div style={{ color: '#b49a85', fontSize: 14, marginTop: 2 }}>{job.company} · <span style={{ textTransform: 'capitalize' }}>{job.source}</span></div>
                    {typeof job.score === 'number' && <ScoreBadge score={job.score} reason={job.reason} />}
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                      <EligibilityBadge aiEligible={job.aiEligible} aiEligReason={job.aiEligReason} eligibility={job.eligibility} />
                      {isOneClickApply(job.url)
                        ? <span style={{ fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 999, background: '#12301c', color: '#4ade80' }}>⚡ Easy apply — DAMIELI llena el formulario</span>
                        : applyPlatform(job.url)
                          ? <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 999, background: '#3a2a0d', color: '#fbbf24' }}>🔑 Directo, pide cuenta · {applyPlatform(job.url)}</span>
                          : <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 999, background: '#312015', color: '#cbb49c' }}>🌐 Se aplica en el sitio</span>}
                      {job.postedAt && (() => { const d = Math.floor((Date.now() - new Date(job.postedAt).getTime()) / 864e5); return isNaN(d) ? null : <span style={{ fontSize: 11, padding: '3px 9px', borderRadius: 999, background: 'rgba(0,0,0,0.06)', color: '#dcc9b4' }}>{d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`}</span> })()}
                      {[job.remoteType, job.location, job.salaryText].filter(Boolean).map((tag, k) => (
                        <span key={k} style={{ fontSize: 11, padding: '3px 9px', borderRadius: 999, background: 'rgba(0,0,0,0.06)', color: '#dcc9b4' }}>{tag}</span>
                      ))}
                    </div>
                    <div style={{ marginTop: 14, fontSize: 13, color: '#dcc9b4', lineHeight: 1.55, whiteSpace: 'pre-wrap', maxHeight: 240, overflow: 'auto', borderTop: '1px solid #2f1d12', paddingTop: 12 }}>
                      {job.description ? String(job.description).slice(0, 2500) : 'Sin descripción — abrila con Open & Apply.'}
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
                      <button onClick={() => { markJob(job, 'hidden') }} style={{ padding: '10px 16px', borderRadius: 10, border: '1px solid #5b1f1f', background: '#211610', color: '#f87171', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>🚫 Descartar</button>
                      <button onClick={() => { markJob(job, 'saved'); goNext() }} style={statusBtn(statusOf(job) === 'saved')}>{statusOf(job) === 'saved' ? '★ Saved' : '☆ Guardar'}</button>
                      <PrepApplyButton job={job} />
                      <button onClick={() => onCreateCV(job)} style={primaryBtnStyle}>Create CV →</button>
                      <a href={job.url} target="_blank" rel="noopener noreferrer" style={{ padding: '10px 14px', borderRadius: 10, background: '#241711', color: '#f2e7da', border: '1px solid #312015', fontSize: 13, fontWeight: 600, textDecoration: 'none' }}>Open &amp; Apply →</a>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14 }}>
                    <button onClick={goPrev} disabled={i === 0} style={{ ...navBtn, opacity: i === 0 ? 0.4 : 1 }}>‹ Anterior</button>
                    <button onClick={goNext} disabled={i >= deckJobs.length - 1} style={{ ...navBtn, opacity: i >= deckJobs.length - 1 ? 0.4 : 1 }}>Saltar por ahora ›</button>
                  </div>
                </div>
              )
              })()
            })() : (<>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {pageJobs.map((job, i) => {
                const idx = (page - 1) * JOBS_PER_PAGE + i
                const open = expandedJob === idx
                return (
                <div key={idx} style={{ border: '1px solid rgba(0,0,0,0.08)', borderRadius: 12, padding: 14, background: '#211610' }}>
                  <div style={{ fontWeight: 700, fontSize: 15, color: '#f2e7da' }}>{job.title}</div>
                  <div style={{ color: '#b49a85', fontSize: 13 }}>{job.company} · <span style={{ textTransform: 'capitalize' }}>{job.source}</span></div>
                  {typeof job.score === 'number' && <ScoreBadge score={job.score} reason={job.reason} />}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                    <EligibilityBadge aiEligible={job.aiEligible} aiEligReason={job.aiEligReason} eligibility={job.eligibility} />
                    {applyPlatform(job.url) && <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: '#33200f', color: '#c2410c' }}>⚡ Direct · {applyPlatform(job.url)}</span>}
                    {[job.remoteType, job.location, job.salaryText].filter(Boolean).map((tag, k) => (
                      <span key={k} style={{ fontSize: 11, padding: '3px 9px', borderRadius: 999, background: 'rgba(0,0,0,0.06)', color: '#dcc9b4' }}>{tag}</span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                    <button onClick={() => onCreateCV(job)} style={primaryBtnStyle}>Create tailored CV →</button>
                    <PrepApplyButton job={job} />
                    <a href={job.url} target="_blank" rel="noopener noreferrer" style={{ padding: '9px 14px', borderRadius: 10, background: '#241711', color: '#f2e7da', border: '1px solid #312015', fontSize: 12, fontWeight: 600, textDecoration: 'none' }}>Open &amp; Apply →</a>
                    <button onClick={() => setExpandedJob(open ? null : idx)} style={{ padding: '9px 14px', borderRadius: 10, background: 'transparent', color: '#ea580c', border: '1px solid #3f2a1a', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>{open ? 'Hide details' : 'Details'}</button>
                    <button onClick={() => markJob(job, 'saved')} style={statusBtn(statusOf(job) === 'saved')}>{statusOf(job) === 'saved' ? '★ Saved' : '☆ Save'}</button>
                    <button onClick={() => markJob(job, 'applied')} style={statusBtn(statusOf(job) === 'applied')}>{statusOf(job) === 'applied' ? '✓ Applied' : 'Mark applied'}</button>
                    <button onClick={() => markJob(job, 'hidden')} title="Can't apply to this one? Hide it so it stops showing up." style={{ ...statusBtn(statusOf(job) === 'hidden'), marginLeft: 'auto', color: statusOf(job) === 'hidden' ? '#ea580c' : '#f87171', borderColor: statusOf(job) === 'hidden' ? '#ea580c' : '#5b1f1f' }}>{statusOf(job) === 'hidden' ? '↩ Unhide' : "🚫 Can't apply"}</button>
                  </div>
                  {open && (
                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #2f1d12', fontSize: 13, color: '#dcc9b4', lineHeight: 1.5, whiteSpace: 'pre-wrap', maxHeight: 280, overflow: 'auto' }}>
                      {job.description ? String(job.description).slice(0, 4000) : 'No description provided.'}
                    </div>
                  )}
                </div>
                )
              })}
              {!jobsLoading && !jobsError && jobsList.length === 0 && (
                <p style={{ color: '#b49a85' }}>No jobs loaded yet — hit Refresh.</p>
              )}
            </div>

            {viewed.length > JOBS_PER_PAGE && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', marginTop: 18 }}>
                <button onClick={() => { setJobsPage(Math.max(1, page - 1)); setExpandedJob(null) }} disabled={page === 1} style={pagerBtn(false)}>‹ Prev</button>
                {Array.from({ length: totalPages }).map((_, n) => (
                  <button key={n} onClick={() => { setJobsPage(n + 1); setExpandedJob(null) }} style={pagerBtn(page === n + 1)}>{n + 1}</button>
                ))}
                <button onClick={() => { setJobsPage(Math.min(totalPages, page + 1)); setExpandedJob(null) }} disabled={page === totalPages} style={pagerBtn(false)}>Next ›</button>
              </div>
            )}
            </>)}
          </div>
          )
}
