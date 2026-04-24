// ─── Shared verification types & parsers ────────────────────────────────────
// Used by: verify.ts, admin/index.tsx, status.$id.tsx

export type CheckStatus = "pass" | "fail" | "warn" | "skip" | "error"

export interface CheckSource {
  url: string
  title: string
}

export interface CheckResult {
  status: CheckStatus
  message: string
  sources?: CheckSource[]
  details?: Record<string, unknown>
}

export type CheckResults = Record<string, CheckResult>

export interface RiskFlag {
  severity: "critical" | "warning" | "info"
  flag: string
  detail: string
}

export interface AiAnalysis {
  score: number
  summary: string
  riskFlags: RiskFlag[]
  recommendation: string
}

// ─── Typed JSON parsers for DB columns ──────────────────────────────────────

export function parseVerificationResult(
  raw: string | null
): CheckResults | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as CheckResults
  } catch {
    return null
  }
}

export function parseRiskFlags(raw: string | null): RiskFlag[] {
  if (!raw) return []
  try {
    return JSON.parse(raw) as RiskFlag[]
  } catch {
    return []
  }
}

// ─── Domain extraction utility ──────────────────────────────────────────────

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return url.replace(/^https?:\/\//, "").split("/")[0]
  }
}
