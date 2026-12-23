export interface Job {
  id: string
  title: string
  company: string
  start: string
  end: string
  location: string
  description: string
  technologies: string
}

export interface Education {
  id: string
  degree: string
  school: string
  startYear: string
  endYear: string
  notes: string
}

export interface Certification {
  id: string
  name: string
  issuer: string
  date: string
  credentialId: string
}

export interface Language {
  id: string
  name: string
  level: string
}

export interface UserProfile {
  name: string
  headline: string
  email: string
  phone: string
  location: string
  linkedin: string
  portfolio: string
  summary: string
  achievements: string
  jobs: Job[]
  education: Education[]
  certifications: Certification[]
  languages: Language[]
  skills: string[]
  uploadedCVText: string
  // Encuesta de onboarding: roles EXACTOS que busca (sin adivinar por keywords)
  jobSurvey?: { roles: string[]; avoid: string[]; topSkills: string[]; seniority: string; yearsExp: number; modality: string; workType: string; english: string; country: string; minSalaryUSD: number; savedAt: string }
}

export interface GeneratedCV {
  id: string
  role: string
  company: string
  jobUrl: string
  generatedAt: string
  atsScore: number
  matchedKeywords: string[]
  timeSavedMinutes: number
  cvData: CVData
  templateId?: string
}

export interface CVData {
  summary: string
  experience: CVExperience[]
  education: CVEducation[]
  skills: string[]
  certifications: string[]
  languages: string[]
}

export interface CVExperience {
  title: string
  company: string
  dates: string
  location?: string
  bullets: string[]
}

export interface CVEducation {
  degree: string
  school: string
  year: string
  note?: string
}

// A job as shown in the Jobs tab: a normalized listing from the aggregator
// plus the AI-match fields added by Smart match.
export interface JobListing {
  source: string
  title: string
  company: string
  description: string
  url: string
  location?: string
  remoteType?: string
  eligibility?: string
  salaryText?: string | null
  postedAt?: string | null
  score?: number | null
  reason?: string
  aiEligible?: string
  aiEligReason?: string
}

export interface AppState {
  profile: UserProfile
  history: GeneratedCV[]
  stats: {
    cvsGenerated: number
    jobsAnalyzed: number
    totalTimeSaved: number
  }
  templateId?: string
  outputLanguage?: 'English' | 'Spanish'
}
