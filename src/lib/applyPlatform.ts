// PLATFORMS, NOT SITES — the core product principle. DAMIELI supports a finite
// set of ATS platforms whose application forms share one skeleton across
// thousands of employers. "Every website changes" stops being a problem: one
// platform adapter covers them all, and the AI handles the per-job variance
// (custom screening questions). Jobs on these platforms are DIRECT-APPLY:
// the link is the employer's own form, fillable by the DAMIELI agent.
// noAccount=true → the candidate form submits with NO login (name/email/CV →
// Submit). Those are the true "⚡ select and apply" jobs. Platforms that force
// a candidate account (Amazon, SmartRecruiters/Workday) are still direct, but
// can't be one-click — flagged separately so the UI is honest about it.
const PLATFORMS: Array<{ name: string; test: RegExp; noAccount: boolean }> = [
  { name: 'Greenhouse', test: /greenhouse\.io\//i, noAccount: true },
  { name: 'Lever', test: /jobs\.lever\.co\//i, noAccount: true },
  { name: 'Ashby', test: /jobs\.ashbyhq\.com\//i, noAccount: true },
  { name: 'SmartRecruiters', test: /jobs\.smartrecruiters\.com\//i, noAccount: false },
  { name: 'Amazon', test: /amazon\.jobs\//i, noAccount: false },
]

// Platform name when the job's apply link is a supported direct form; null otherwise.
export function applyPlatform(url: unknown): string | null {
  const u = String(url || '')
  for (const p of PLATFORMS) if (p.test.test(u)) return p.name
  return null
}

// True only for platforms whose form needs no candidate account → one-click.
export function isOneClickApply(url: unknown): boolean {
  const u = String(url || '')
  return PLATFORMS.some((p) => p.noAccount && p.test.test(u))
}
