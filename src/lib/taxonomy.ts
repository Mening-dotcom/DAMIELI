// Taxonomía de familias de rol — clasificación por reglas, $0, instantánea.
// Reemplaza el filtro por palabras exactas: "Customer Experience Associate"
// ahora ES familia support aunque no contenga la keyword del usuario.
// ES/EN. Curada una vez, se afina con uso.

export type RoleFamily =
  | 'support' | 'customer_success' | 'it_support' | 'va' | 'data_entry' | 'qa'
  | 'frontend' | 'backend' | 'fullstack' | 'data_analyst' | 'devops' | 'design' | 'pm' | 'sales'

const FAMILY_RX: Record<RoleFamily, RegExp> = {
  support: /customer (support|service|care|experience|operations)|soporte|servicio al cliente|help ?desk|support (specialist|agent|engineer|representative|associate|analyst)|technical support|call center|contact center|bilingual (agent|support)|cx (specialist|agent|associate)|atenci[oó]n al cliente/i,
  customer_success: /customer success|client success|onboarding (specialist|manager)|customer success manager|csm\b/i,
  it_support: /it support|service desk|desktop support|soporte (ti|it|t[eé]cnico)|system administrator|sysadmin|it (technician|analyst|specialist)|noc /i,
  va: /virtual assistant|asistente virtual|executive assistant|administrative assistant|asistente (administrativ|ejecutiv)/i,
  data_entry: /data entry|digitaci[oó]n|captura de datos|data processing/i,
  qa: /\bqa\b|quality assurance|quality analyst|test (engineer|analyst)|tester|sdet|automation engineer/i,
  frontend: /front[- ]?end|react (developer|engineer)|vue|angular|web developer|ui (developer|engineer)/i,
  backend: /back[- ]?end|node\.?js|java (developer|engineer)|python (developer|engineer)|\.net|golang|api (developer|engineer)|ruby/i,
  fullstack: /full[- ]?stack/i,
  data_analyst: /data analyst|analista de datos|bi analyst|business intelligence|reporting analyst|analytics (analyst|engineer)|data scientist/i,
  devops: /devops|cloud engineer|site reliability|sre\b|platform engineer|infrastructure engineer|kubernetes/i,
  design: /\bux\b|ui designer|product designer|graphic designer|dise[nñ]ador|visual designer/i,
  pm: /project manager|product manager|scrum master|program manager|project coordinator|product owner/i,
  sales: /sales|ventas|account executive|business development|bdr\b|sdr\b|account manager|comercial/i,
}

// Qué familias corresponden a cada opción de la encuesta (SurveyModal ROLE_OPTIONS)
const SURVEY_TO_FAMILY: Record<string, RoleFamily[]> = {
  'customer support': ['support'],
  'customer success': ['customer_success'],
  'soporte técnico / it support': ['it_support', 'support'],
  'virtual assistant': ['va'],
  'data entry': ['data_entry'],
  'qa tester': ['qa'],
  'frontend developer': ['frontend', 'fullstack'],
  'backend developer': ['backend', 'fullstack'],
  'full-stack developer': ['fullstack', 'frontend', 'backend'],
  'data analyst': ['data_analyst'],
  'devops / cloud': ['devops'],
  'ventas / sales': ['sales'],
  'diseño / ux': ['design'],
  'project management': ['pm'],
}

export function classifyTitle(title: string): RoleFamily[] {
  const out: RoleFamily[] = []
  for (const [fam, rx] of Object.entries(FAMILY_RX) as [RoleFamily, RegExp][]) {
    if (rx.test(title)) out.push(fam)
  }
  return out
}

// Roles de la encuesta (chips + texto libre) → familias. El texto libre se
// clasifica con las mismas reglas, así "mesa de ayuda" cae en support.
export function surveyRolesToFamilies(roles: string[]): RoleFamily[] {
  const fams = new Set<RoleFamily>()
  for (const r of roles) {
    const key = r.trim().toLowerCase()
    for (const f of SURVEY_TO_FAMILY[key] || []) fams.add(f)
    for (const f of classifyTitle(r)) fams.add(f)
  }
  return Array.from(fams)
}

// Nivel gerencial: si la persona es Junior, estos títulos no deben liderar su lista.
export const MANAGER_RX = /\b(manager|director|head of|vp|vice president|chief|principal|staff)\b/i

export function familyMatch(title: string, fams: RoleFamily[]): boolean {
  if (!fams.length) return true
  return fams.some((f) => FAMILY_RX[f].test(title))
}
