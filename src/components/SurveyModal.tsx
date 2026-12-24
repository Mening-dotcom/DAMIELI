'use client'
// Encuesta de onboarding (90 segundos, $0 en IA): captura EXACTAMENTE qué
// buscar para cada persona en vez de adivinar por palabras del CV. Ayuda a
// ambas partes: pool preciso + smart match más barato (los 100 candidatos
// pre-filtrados ya vienen buenos).
import React from 'react'
import { primaryBtnStyle } from './ui'

export interface JobSurvey {
  roles: string[]; avoid: string[]; topSkills: string[]
  seniority: string; yearsExp: number; modality: string; workType: string
  english: string; country: string; minSalaryUSD: number; savedAt: string
}

const ROLE_OPTIONS = [
  'Customer support', 'Customer success', 'Soporte técnico / IT support', 'Virtual assistant',
  'Data entry', 'QA tester', 'Frontend developer', 'Backend developer', 'Full-stack developer',
  'Data analyst', 'DevOps / Cloud', 'Ventas / Sales', 'Diseño / UX', 'Project management',
]

export function SurveyModal({ onSave, onSkip }: { onSave: (s: JobSurvey) => void; onSkip: () => void }) {
  const [roles, setRoles] = React.useState<string[]>([])
  const [custom, setCustom] = React.useState('')
  const [avoid, setAvoid] = React.useState('')
  const [skills, setSkills] = React.useState('')
  const [seniority, setSeniority] = React.useState('Junior')
  const [yearsExp, setYearsExp] = React.useState(1)
  const [modality, setModality] = React.useState('remote')
  const [workType, setWorkType] = React.useState('full-time')
  const [english, setEnglish] = React.useState('Intermedio')
  const [country, setCountry] = React.useState('Costa Rica')
  const [minSalary, setMinSalary] = React.useState(0)

  const toggle = (r: string) => setRoles((prev) => prev.includes(r) ? prev.filter((x) => x !== r) : prev.length >= 6 ? prev : [...prev, r])
  const split = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean)
  const allRoles = [...roles, ...split(custom)].slice(0, 8)

  const chip = (active: boolean): React.CSSProperties => ({
    padding: '8px 12px', borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: 'pointer',
    border: '1px solid ' + (active ? '#ea580c' : '#ffe3cc'), background: active ? '#fff7ed' : '#ffffff', color: active ? '#ea580c' : '#44403c',
  })
  const lbl: React.CSSProperties = { fontSize: 13, fontWeight: 700, color: '#44403c', marginBottom: 6 }
  const sel: React.CSSProperties = { padding: '9px 12px', borderRadius: 10, border: '1px solid #d6d3d1', fontSize: 14, background: '#ffffff', color: '#1c1917' }
  const col: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4 }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,25,23,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60, padding: 16 }}>
      <div style={{ background: '#ffffff', borderRadius: 16, padding: 24, maxWidth: 580, width: '100%', maxHeight: '92vh', overflow: 'auto' }}>
        <h2 style={{ fontFamily: 'Syne', fontSize: 22, fontWeight: 800, margin: '0 0 4px', color: '#1c1917' }}>¿Qué trabajo buscás?</h2>
        <p style={{ fontSize: 13, color: '#78716c', margin: '0 0 16px' }}>90 segundos. Con esto DAMIELI busca EXACTAMENTE lo tuyo en vez de adivinar. Lo cambiás cuando querás en Settings.</p>

        <div style={lbl}>Roles que te interesan (1 a 6)</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          {ROLE_OPTIONS.map((r) => (
            <button key={r} type="button" onClick={() => toggle(r)} style={chip(roles.includes(r))}>{r}</button>
          ))}
        </div>
        <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Otros roles (coma): ej. Scrum master, Bilingual agent" style={{ ...sel, width: '100%', marginBottom: 10 }} />
        <input value={avoid} onChange={(e) => setAvoid(e.target.value)} placeholder="Roles que NO querés ver (coma): ej. ventas, cold calling" style={{ ...sel, width: '100%', marginBottom: 10 }} />
        <input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="Tus 5 skills top (coma): ej. Excel, SQL, React, inglés, SAP" style={{ ...sel, width: '100%', marginBottom: 16 }} />

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          <label style={col}><span style={lbl}>Nivel</span>
            <select value={seniority} onChange={(e) => setSeniority(e.target.value)} style={sel}><option>Junior</option><option>Mid</option><option>Senior</option></select>
          </label>
          <label style={col}><span style={lbl}>Años de experiencia</span>
            <input type="number" min={0} max={40} value={yearsExp} onChange={(e) => setYearsExp(Number(e.target.value) || 0)} style={{ ...sel, width: 90 }} />
          </label>
          <label style={col}><span style={lbl}>Modalidad</span>
            <select value={modality} onChange={(e) => setModality(e.target.value)} style={sel}><option value="remote">Remoto</option><option value="onsite">Presencial</option><option value="any">Ambos</option></select>
          </label>
          <label style={col}><span style={lbl}>Jornada</span>
            <select value={workType} onChange={(e) => setWorkType(e.target.value)} style={sel}><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contrato / freelance</option></select>
          </label>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
          <label style={col}><span style={lbl}>Inglés</span>
            <select value={english} onChange={(e) => setEnglish(e.target.value)} style={sel}><option>Básico</option><option>Intermedio</option><option>Avanzado</option></select>
          </label>
          <label style={col}><span style={lbl}>País donde vivís</span>
            <input value={country} onChange={(e) => setCountry(e.target.value)} style={{ ...sel, width: 160 }} />
          </label>
          <label style={col}><span style={lbl}>Salario mínimo (USD/mes, 0 = sin filtro)</span>
            <input type="number" min={0} step={100} value={minSalary} onChange={(e) => setMinSalary(Number(e.target.value) || 0)} style={{ ...sel, width: 140 }} />
          </label>
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" onClick={onSkip} style={{ padding: '10px 16px', borderRadius: 10, border: '1px solid #d6d3d1', background: '#ffffff', color: '#78716c', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Después</button>
          <button type="button" disabled={!allRoles.length} onClick={() => onSave({
            roles: allRoles, avoid: split(avoid).slice(0, 8), topSkills: split(skills).slice(0, 8),
            seniority, yearsExp, modality, workType, english, country: country.trim() || 'Costa Rica',
            minSalaryUSD: minSalary, savedAt: new Date().toISOString(),
          })} style={{ ...primaryBtnStyle, opacity: allRoles.length ? 1 : 0.5 }}>Buscar mis trabajos →</button>
        </div>
      </div>
    </div>
  )
}
