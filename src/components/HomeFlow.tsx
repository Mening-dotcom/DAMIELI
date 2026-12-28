'use client'
// Home nuevo: la portada ES el flujo del objetivo — 4 segmentos con tu progreso
// real y un CTA que te lleva al paso donde vas. Nada decorativo.
import React from 'react'
import { Screen } from './ui'

export function HomeFlow({ strength, jobsLeft, savedCount, appliedCount, cvsGenerated, hasSurvey, setScreen, onOpenSurvey }: {
  strength: number
  jobsLeft: number
  savedCount: number
  appliedCount: number
  cvsGenerated: number
  hasSurvey: boolean
  setScreen: (s: Screen) => void
  onOpenSurvey: () => void
}) {
  const steps = [
    { n: 1, key: 'profile' as Screen, title: 'Tu perfil', desc: 'La materia prima del CV y del match.', stat: `${strength}% completo`, done: strength >= 70, cta: strength >= 70 ? 'Revisar' : 'Completar' },
    { n: 2, key: 'jobs' as Screen, title: 'Tus trabajos', desc: 'Una carta a la vez: derecha abre y aplicás, izquierda descarta.', stat: jobsLeft > 0 ? `${jobsLeft} por decidir` : 'al día ✓', done: savedCount + appliedCount > 0, cta: 'Deslizar' },
    { n: 3, key: 'generate' as Screen, title: 'CV a medida', desc: 'Pegá el puesto y sale tu CV de una página, verídico.', stat: cvsGenerated > 0 ? `${cvsGenerated} generados` : 'aún ninguno', done: cvsGenerated > 0, cta: 'Generar' },
    { n: 4, key: 'history' as Screen, title: 'Guardados', desc: 'Lo que te gustó, listo para aplicar con su CV.', stat: appliedCount > 0 ? `${appliedCount} aplicadas` : `${savedCount} guardados`, done: appliedCount > 0, cta: 'Ver' },
  ]
  const next = !hasSurvey ? null : steps.find((s) => !s.done) || steps[1]

  return (
    <div className="fade-in" style={{ maxWidth: 640, margin: '0 auto' }}>
      <h1 style={{ fontFamily: 'Syne', fontSize: 28, fontWeight: 800, letterSpacing: -0.5, margin: '6px 0 4px', color: '#3e2f25' }}>Encontrá tu mejor opción.</h1>
      <p style={{ color: '#8a6f5c', fontSize: 14, margin: '0 0 18px' }}>Empleos de empresas directas + un CV que abre puertas. Este es tu camino:</p>

      {!hasSurvey && (
        <button onClick={onOpenSurvey} style={{ width: '100%', textAlign: 'left', marginBottom: 14, padding: '16px 18px', borderRadius: 14, border: '1px solid #ffd9b8', background: 'linear-gradient(90deg,#fff7ed,#fff7ed)', cursor: 'pointer' }}>
          <div style={{ fontWeight: 800, fontSize: 15, color: '#c2410c' }}>📋 Empezá aquí: contanos qué buscás (90 seg)</div>
          <div style={{ fontSize: 13, color: '#8a6f5c', marginTop: 2 }}>Con tu encuesta, la lista de trabajos es exactamente lo tuyo.</div>
        </button>
      )}

      <div style={{ display: 'grid', gap: 12 }}>
        {steps.map((s, i) => (
          <button key={s.key} className="card-in" onClick={() => setScreen(s.key)} style={{ animationDelay: `${i * 70}ms`, display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', padding: '16px 18px', borderRadius: 14, border: '1px solid ' + (next && next.key === s.key ? '#ea580c' : '#eaddcc'), background: '#ffffff', cursor: 'pointer', boxShadow: next && next.key === s.key ? '0 8px 26px rgba(234,88,12,0.14)' : 'none' }}>
            <span style={{ width: 34, height: 34, borderRadius: 999, flexShrink: 0, display: 'grid', placeItems: 'center', fontWeight: 800, fontFamily: 'Syne', background: s.done ? '#dcfce7' : '#fff7ed', color: s.done ? '#15803d' : '#ea580c' }}>{s.done ? '✓' : s.n}</span>
            <span style={{ flex: 1 }}>
              <span style={{ display: 'block', fontWeight: 800, fontSize: 15, color: '#3e2f25' }}>{s.title} <span style={{ fontWeight: 600, fontSize: 12, color: '#8a6f5c' }}>· {s.stat}</span></span>
              <span style={{ display: 'block', fontSize: 13, color: '#8a6f5c', marginTop: 2 }}>{s.desc}</span>
            </span>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#ea580c', whiteSpace: 'nowrap' }}>{s.cta} →</span>
          </button>
        ))}
      </div>

      {next && (
        <button onClick={() => setScreen(next.key)} style={{ width: '100%', marginTop: 16, padding: '15px 18px', borderRadius: 14, border: 'none', cursor: 'pointer', fontSize: 15, fontWeight: 800, color: '#ffffff', background: 'linear-gradient(90deg,#ea580c,#ff6b00)', boxShadow: '0 10px 30px rgba(234,88,12,0.25)' }}>
          Continuar: {next.title} →
        </button>
      )}
    </div>
  )
}
