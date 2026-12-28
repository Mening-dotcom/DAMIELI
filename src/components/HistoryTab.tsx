'use client'
import React from 'react'
import { AppState, UserProfile, GeneratedCV } from '@/lib/types'
import { downloadPDF } from '@/lib/export'
import { ghostBtnStyle, primaryBtnStyle } from './ui'

type SavedRec = { url: string; title: string; company: string; description?: string; savedAt: string }

export function HistoryTab({ history, stats, profile, serverHistory, isMobile, effectiveTemplateId, onView, onRefreshServer, savedJobs, jobStatusMap, onApplyOpen, onMark, onGenerateCV }: {
  history: GeneratedCV[]
  stats: AppState['stats']
  profile: UserProfile
  serverHistory: GeneratedCV[]
  isMobile: boolean
  effectiveTemplateId: string
  onView: (cv: GeneratedCV) => void
  onRefreshServer: () => void
  savedJobs: Record<string, SavedRec>
  jobStatusMap: Record<string, string>
  onApplyOpen: (url: string) => void
  onMark: (j: SavedRec, st: 'saved' | 'applied') => void
  onGenerateCV: (j: SavedRec) => void
}) {
  const saved = Object.values(savedJobs).sort((a, b) => b.savedAt.localeCompare(a.savedAt))
  const responsiveTwoColGrid = isMobile ? '1fr' : '1fr 1fr'
  return (
          <div className="fade-in">
            <h1 style={{ fontFamily: 'Syne', fontSize: 24, fontWeight: 800, margin: '0 0 4px', color: '#7c2d12' }}>Guardados</h1>
            <p style={{ color: '#8a6f5c', fontSize: 13, margin: '0 0 14px' }}>Lo que te gustó, listo para aplicar. Un toque abre el formulario, otro genera el CV.</p>
            {!saved.length && <div style={{ padding: '18px', borderRadius: 14, border: '1px dashed #dcc9b6', color: '#8a6f5c', fontSize: 13, marginBottom: 20 }}>Nada guardado aún — en Trabajos, deslizá a la derecha o tocá ☆ Guardar.</div>}
            <div style={{ display: 'grid', gap: 10, marginBottom: 26 }}>
              {saved.map((j) => {
                const applied = jobStatusMap[j.url] === 'applied'
                return (
                  <div key={j.url} className="card-in" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: '14px 16px', borderRadius: 14, border: '1px solid #f1e5d8', background: '#fff' }}>
                    <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 14, color: '#3e2f25', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{j.title}</div>
                      <div style={{ fontSize: 12, color: '#8a6f5c' }}>{j.company}{applied ? ' · ✓ aplicado' : ''}</div>
                    </div>
                    <button onClick={() => onApplyOpen(j.url)} style={{ padding: '9px 13px', borderRadius: 10, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 800, color: '#fff', background: 'linear-gradient(90deg,#ea580c,#ff6b00)' }}>Abrir y aplicar ↗</button>
                    <button onClick={() => onGenerateCV(j)} style={{ padding: '9px 13px', borderRadius: 10, border: '1px solid #fed7aa', background: '#fff7ed', color: '#c2410c', cursor: 'pointer', fontSize: 12, fontWeight: 700 }}>⚡ Generar CV</button>
                    {!applied && <button onClick={() => onMark(j, 'applied')} style={{ padding: '9px 13px', borderRadius: 10, border: '1px solid #dcc9b6', background: '#fff', color: '#57534e', cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>✓ Ya apliqué</button>}
                    <button onClick={() => onMark(j, applied ? 'applied' : 'saved')} title="Quitar de guardados" style={{ padding: '9px 11px', borderRadius: 10, border: 'none', background: 'transparent', color: '#b49a85', cursor: 'pointer', fontSize: 14 }}>✕</button>
                  </div>
                )
              })}
            </div>
            <div style={{ marginBottom: 24 }}>
              <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: -0.5, marginBottom: 4, color: '#7c2d12' }}>History</h1>
              <p style={{ color: '#7c2d12', fontSize: 13 }}>All your generated CVs — {stats.totalTimeSaved} minutes saved so far</p>
              <p style={{ color: '#7c2d12', fontSize: 12, marginTop: 6 }}>Choose English or Spanish before generating your CV.</p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, fontSize: 12, color: '#7c2d12' }}>
                <span>{serverHistory.length} records stored on the server</span>
                <button onClick={onRefreshServer} style={{ border: '1px solid #7c2d12', background: 'transparent', color: '#7c2d12', borderRadius: 8, padding: '5px 10px', cursor: 'pointer' }}>Refresh server history</button>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: responsiveTwoColGrid, gap: 12, marginBottom: 20 }}>
              <div style={{ padding: '18px 20px', borderRadius: 18, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ fontSize: 12, color: '#7c2d12', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>Local history</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#7c2d12' }}>{history.length}</div>
                <div style={{ fontSize: 12, color: '#7c2d12', marginTop: 6 }}>CVs stored in this browser.</div>
              </div>
              <div style={{ padding: '18px 20px', borderRadius: 18, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ fontSize: 12, color: '#7c2d12', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>Server history</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#7c2d12' }}>{serverHistory.length}</div>
                <div style={{ fontSize: 12, color: '#7c2d12', marginTop: 6 }}>CVs backed up to your account.</div>
              </div>
            </div>

            {history.length === 0 && serverHistory.length === 0 && (
              <div style={{ color: 'var(--muted)', fontSize: 13, padding: '20px 0' }}>No CVs generated yet. Start with Generate CV to see your first draft here.</div>
            )}

            {history.map(h => (
              <div key={h.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '18px 20px', marginBottom: 12, display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', justifyContent: 'space-between', flexDirection: isMobile ? 'column' : 'row', gap: isMobile ? 10 : 0 }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{h.role} <span style={{ color: 'var(--muted)', fontWeight: 400 }}>@ {h.company}</span></div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                    {h.generatedAt} · ATS: <span style={{ color: 'var(--accent)' }}>{h.atsScore}%</span> · {h.matchedKeywords.slice(0, 3).join(', ')}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexDirection: isMobile ? 'column' : 'row', width: isMobile ? '100%' : 'auto' }}>
                  <button onClick={() => onView(h)} style={ghostBtnStyle}>View</button>
                  <button onClick={() => downloadPDF(profile, h.cvData, h.role, undefined, h.templateId || effectiveTemplateId)} style={primaryBtnStyle}>⬇ PDF</button>
                </div>
              </div>
            ))}

            {serverHistory.length > 0 && (
              <div style={{ marginTop: 24, padding: '18px 20px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 18 }}>
                <div style={{ marginBottom: 12, fontSize: 13, color: 'var(--info)', fontWeight: 600 }}>Server-persisted history</div>
                {serverHistory.map(h => (
                  <div key={h.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: '16px 18px', marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{h.role} <span style={{ color: 'var(--muted)', fontWeight: 400 }}>@ {h.company}</span></div>
                      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                        {h.generatedAt} · ATS: <span style={{ color: 'var(--accent)' }}>{h.atsScore}%</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button onClick={() => onView(h)} style={ghostBtnStyle}>View</button>
                      <button onClick={() => downloadPDF(profile, h.cvData, h.role, undefined, h.templateId || effectiveTemplateId)} style={primaryBtnStyle}>⬇ PDF</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
  )
}
