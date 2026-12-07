// PLATFORMS, NOT SITES — the core product principle. DAMIELI supports a finite
// set of ATS platforms whose application forms share one skeleton across
// thousands of employers. "Every website changes" stops being a problem: one
// platform adapter covers them all, and the AI handles the per-job variance
// (custom screening questions). Jobs on these platforms are DIRECT-APPLY:
// the link is the employer's own form, fillable by the DAMIELI agent.
const PLATFORMS: Array<{ name: string; test: RegExp }> = [
  { name: 'Greenhouse', test: /greenhouse\.io\//i },
  { name: 'Lever', test: /jobs\.lever\.co\//i },
  { name: 'Ashby', test: /jobs\.ashbyhq\.com\//i },
  { name: 'SmartRecruiters', test: /jobs\.smartrecruiters\.com\//i },
  { name: 'Amazon', test: /amazon\.jobs\//i },
]

// Platform name when the job's apply link is a supported direct form; null otherwise.
export function applyPlatform(url: unknown): string | null {
  const u = String(url || '')
  for (const p of PLATFORMS) if (p.test.test(u)) return p.name
  return null
}
