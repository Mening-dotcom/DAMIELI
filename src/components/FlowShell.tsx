'use client'
// Navegación nueva (decisión Steven 2026-12-24): lo PRINCIPAL es el flujo lineal
// del objetivo (1 Perfil → 2 Trabajos → 3 CV → 4 Historial) siempre visible
// arriba; el menú ☰ es solo secundario (ayuda, encuesta, settings, cuenta).
// Mismo diseño en móvil y desktop. Flechas ← → del teclado cambian de paso.
import React from 'react'
import { AppState } from '@/lib/types'
import { Screen } from './ui'

export const FLOW_STEPS: { key: Screen; label: string }[] = [
  { key: 'profile', label: 'Perfil' },
  { key: 'jobs', label: 'Trabajos' },
  { key: 'generate', label: 'CV' },
  { key: 'history', label: 'Historial' },
]

export function FlowShell({ screen, onNav, currentUser, logout, setAuthModal, syncStatus, stats, onOpenSurvey }: {
  screen: Screen
  onNav: (s: Screen) => void
  currentUser: { id: string; email: string } | null
  logout: () => void
  setAuthModal: (m: 'login' | 'signup' | null) => void
  syncStatus: string
  stats: AppState['stats']
  onOpenSurvey: () => void
}) {
  const [menu, setMenu] = React.useState(false)
  // Música de fondo (pieza ORIGINAL, sin copyright). Los navegadores bloquean
  // autoplay con sonido: arranca en el PRIMER toque/click. 🔊 la apaga.
  const [music, setMusic] = React.useState(true)
  const audioRef = React.useRef<HTMLAudioElement | null>(null)
  React.useEffect(() => {
    let pref = 'on'
    try { pref = window.localStorage.getItem('damieli_music') || 'on' } catch { /* ignore */ }
    setMusic(pref !== 'off')
    const audio = new Audio('/lofi-loop.wav')
    audio.loop = true; audio.volume = 0.3
    audioRef.current = audio
    const unlock = () => {
      let p = 'on'
      try { p = window.localStorage.getItem('damieli_music') || 'on' } catch { /* ignore */ }
      if (p !== 'off') audio.play().catch(() => { /* bloqueado */ })
      window.removeEventListener('pointerdown', unlock)
    }
    window.addEventListener('pointerdown', unlock)
    return () => { window.removeEventListener('pointerdown', unlock); audio.pause() }
  }, [])
  const toggleMusic = () => {
    const next = !music
    setMusic(next)
    try { window.localStorage.setItem('damieli_music', next ? 'on' : 'off') } catch { /* ignore */ }
    const a = audioRef.current
    if (a) { if (next) a.play().catch(() => { /* necesita gesto */ }); else a.pause() }
  }
  const [help, setHelp] = React.useState(false)

  // Teclado: ← → navegan el flujo (solo si no estás escribiendo en un campo)
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      const idx = FLOW_STEPS.findIndex((s) => s.key === screen)
      if (e.key === 'ArrowRight' && idx >= 0 && idx < FLOW_STEPS.length - 1) onNav(FLOW_STEPS[idx + 1].key)
      if (e.key === 'ArrowLeft' && idx > 0) onNav(FLOW_STEPS[idx - 1].key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screen, onNav])

  const activeIdx = FLOW_STEPS.findIndex((s) => s.key === screen)
  const menuItem: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: '12px 14px', borderRadius: 10, border: 'none', background: 'transparent', color: '#3e2f25', fontSize: 14, fontWeight: 600, cursor: 'pointer' }

  return (
    <>
      <header style={{ position: 'sticky', top: 0, zIndex: 50, background: 'rgba(255,255,255,0.97)', backdropFilter: 'blur(10px)', borderBottom: '1px solid rgba(62,47,37,0.08)' }}>
        <div style={{ maxWidth: 900, margin: '0 auto', padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <button onClick={() => onNav('home')} style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}>
            <span style={{ fontFamily: 'Syne', fontSize: 20, fontWeight: 900, letterSpacing: -0.5, background: 'linear-gradient(90deg,#ea580c,#ff6b00)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>DAMIELI</span>
          </button>
          <div style={{ flex: 1 }} />
          <button onClick={toggleMusic} aria-label="Música" title={music ? 'Apagar música' : 'Encender música'} style={{ border: '1px solid rgba(62,47,37,0.12)', background: '#fff', borderRadius: 10, padding: '7px 11px', cursor: 'pointer', fontSize: 15 }}>{music ? '🔊' : '🔇'}</button>
          <button onClick={() => setMenu((v) => !v)} aria-label="Menú" style={{ border: '1px solid rgba(62,47,37,0.12)', background: '#ffffff', color: '#3e2f25', borderRadius: 10, padding: '7px 11px', cursor: 'pointer', fontSize: 15 }}>☰</button>
        </div>
        {/* Stepper lineal del objetivo */}
        <div style={{ maxWidth: 900, margin: '0 auto', padding: '0 12px 10px', display: 'flex', gap: 6, overflowX: 'auto' }}>
          {FLOW_STEPS.map((s, i) => {
            const active = screen === s.key
            const done = activeIdx > i && activeIdx !== -1
            return (
              <button key={s.key} onClick={() => onNav(s.key)} style={{ flex: '1 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '9px 12px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', border: '1px solid ' + (active ? '#ea580c' : '#eaddcc'), background: active ? 'linear-gradient(90deg,#ea580c,#ff6b00)' : '#ffffff', color: active ? '#ffffff' : done ? '#15803d' : '#8a6f5c' }}>
                <span style={{ width: 20, height: 20, borderRadius: 999, display: 'grid', placeItems: 'center', fontSize: 11, background: active ? 'rgba(255,255,255,0.25)' : done ? '#dcfce7' : '#f3ead9', color: active ? '#ffffff' : done ? '#15803d' : '#8a6f5c' }}>{done ? '✓' : i + 1}</span>
                {s.label}
              </button>
            )
          })}
        </div>
      </header>

      {/* Menú secundario: nada del flujo principal aquí */}
      {menu && <div onClick={() => setMenu(false)} style={{ position: 'fixed', inset: 0, zIndex: 55, background: 'rgba(62,47,37,0.25)' }} />}
      {menu && (
        <div style={{ position: 'fixed', top: 54, right: 10, zIndex: 60, width: 270, background: '#ffffff', borderRadius: 14, border: '1px solid rgba(62,47,37,0.10)', boxShadow: '0 18px 50px rgba(62,47,37,0.18)', padding: 10 }}>
          <div style={{ padding: '8px 14px 10px', borderBottom: '1px solid #fde9d7', marginBottom: 6 }}>
            {currentUser
              ? <div style={{ fontSize: 12, color: '#8a6f5c' }}>Sesión: <strong style={{ color: '#3e2f25' }}>{currentUser.email}</strong>{syncStatus ? <div style={{ marginTop: 4, fontSize: 11 }}>{syncStatus}</div> : null}</div>
              : <div style={{ fontSize: 12, color: '#8a6f5c' }}>Iniciá sesión para guardar tu perfil e historial.</div>}
          </div>
          <button style={menuItem} onClick={() => { setMenu(false); onOpenSurvey() }}>📋 Mi encuesta (roles y filtros)</button>
          <button style={menuItem} onClick={() => { setMenu(false); onNav('settings') }}>⚙ Ajustes de búsqueda</button>
          <button style={menuItem} onClick={() => { setMenu(false); setHelp(true) }}>❓ Ayuda y preguntas frecuentes</button>
          <div style={{ borderTop: '1px solid #fde9d7', margin: '6px 0' }} />
          {currentUser
            ? <button style={{ ...menuItem, color: '#b91c1c' }} onClick={() => { setMenu(false); logout() }}>⎋ Cerrar sesión</button>
            : (
              <div style={{ display: 'flex', gap: 8, padding: '4px 10px 8px' }}>
                <button onClick={() => { setMenu(false); setAuthModal('login') }} style={{ flex: 1, padding: '10px 12px', borderRadius: 10, background: '#ea580c', color: '#ffffff', border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 700 }}>Login</button>
                <button onClick={() => { setMenu(false); setAuthModal('signup') }} style={{ flex: 1, padding: '10px 12px', borderRadius: 10, background: '#ffffff', color: '#3e2f25', border: '1px solid #dcc9b6', cursor: 'pointer', fontSize: 13, fontWeight: 700 }}>Sign up</button>
              </div>
            )}
          <div style={{ padding: '8px 14px 4px', borderTop: '1px solid #fde9d7', marginTop: 6, fontSize: 11, color: '#b49a85', lineHeight: 1.6 }}>
            Created by Steven M · {stats.cvsGenerated} CVs · {stats.totalTimeSaved}m ahorrados
          </div>
        </div>
      )}

      {/* Ayuda / FAQ */}
      {help && (
        <div onClick={() => setHelp(false)} style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(62,47,37,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#ffffff', borderRadius: 16, padding: 24, maxWidth: 520, width: '100%', maxHeight: '85vh', overflow: 'auto' }}>
            <h2 style={{ fontFamily: 'Syne', fontSize: 20, fontWeight: 800, margin: '0 0 14px', color: '#3e2f25' }}>Ayuda</h2>
            {[
              ['¿Qué es DAMIELI?', 'Te ayuda a encontrar tu mejor opción de trabajo y a abrir la puerta con un CV a medida. Empleos de empresas directas, sin intermediarios ni bolsas de pago.'],
              ['¿Cómo uso Trabajos?', 'Una carta a la vez: deslizá a la derecha para abrir y aplicar, a la izquierda para descartar (no vuelve a aparecer). En computadora también sirven las flechas ← →.'],
              ['¿De dónde salen los trabajos?', 'De los sistemas públicos de contratación de ~240 empresas (Greenhouse, Lever, Ashby y más), filtrados para que puedas aplicar desde tu país.'],
              ['¿Cómo mejoro mis resultados?', 'Completá tu perfil y la encuesta (menú ☰ → Mi encuesta). Cuanto más exactos tus roles y skills, mejor tu lista.'],
              ['¿El CV es verídico?', 'Sí — el CV se arma SOLO con lo que está en tu perfil. Nunca se inventa experiencia.'],
            ].map(([q, a]) => (
              <div key={q} style={{ marginBottom: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 14, color: '#3e2f25' }}>{q}</div>
                <div style={{ fontSize: 13, color: '#6b543f', lineHeight: 1.55 }}>{a}</div>
              </div>
            ))}
            <div style={{ fontSize: 13, color: '#6b543f', borderTop: '1px solid #fde9d7', paddingTop: 10 }}>Contacto: <a href="mailto:menabravo.steven@gmail.com" style={{ color: '#ea580c', fontWeight: 700 }}>escribir al creador</a></div>
            <div style={{ textAlign: 'right', marginTop: 14 }}>
              <button onClick={() => setHelp(false)} style={{ padding: '9px 16px', borderRadius: 10, border: '1px solid #dcc9b6', background: '#ffffff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
