import type { Application } from "@/db/schema"

// ─── Eligibility ────────────────────────────────────────────────────────────

/** Maximum company age (in years) to be eligible for the program. */
export const MAX_COMPANY_AGE_YEARS = 7

// ─── Funding Sources ────────────────────────────────────────────────────────

export const FUNDING_SOURCES = [
  "no_external_funding",
  "bootstrapped",
  "pre_seed",
  "seed",
  "series_a",
  "series_b_plus",
] as const

export type FundingSource = (typeof FUNDING_SOURCES)[number]

export const FUNDING_SOURCE_LABELS: Record<FundingSource, string> = {
  no_external_funding: "No External Funding",
  bootstrapped: "Bootstrapped / Self-funded",
  pre_seed: "Pre-Seed",
  seed: "Seed",
  series_a: "Series A",
  series_b_plus: "Series B+",
}

// ─── Funding Ranges ─────────────────────────────────────────────────────────

export const FUNDING_RANGES = [
  { label: "No external funding", value: "0", estimated: 0 },
  { label: "Under $1M", value: "0-1m", estimated: 500_000 },
  { label: "$1M - $5M", value: "1m-5m", estimated: 3_000_000 },
  { label: "$5M - $10M", value: "5m-10m", estimated: 7_500_000 },
  { label: "$10M+", value: "10m+", estimated: 10_000_000 },
] as const

/** Map from funding range value to estimated dollar amount — used by the verification pipeline. */
export const FUNDING_AMOUNT_MAP: Record<string, number> = Object.fromEntries(
  FUNDING_RANGES.map((r) => [r.value, r.estimated])
)

// ─── Credit Tiers ───────────────────────────────────────────────────────────

export const CREDIT_TIERS = [
  { value: 10_000, label: "$10,000 — Under $1M / Bootstrapped" },
  { value: 100_000, label: "$100,000 — $1M+ Funding" },
  { value: 350_000, label: "$350,000 — $5M+ Funding" },
] as const

// ─── Application Status ─────────────────────────────────────────────────────

type AppStatus = NonNullable<Application["status"]>

export const STATUS_CONFIG: Record<
  AppStatus,
  {
    label: string
    variant: "default" | "secondary" | "destructive" | "outline"
  }
> = {
  pending: { label: "Pending", variant: "secondary" },
  in_review: { label: "In Review", variant: "outline" },
  approved: { label: "Approved", variant: "default" },
  rejected: { label: "Rejected", variant: "destructive" },
  needs_info: { label: "Needs Info", variant: "outline" },
}

// ─── Verification Check Labels ──────────────────────────────────────────────

/** Canonical check IDs and their human-readable labels used across admin UI and status page. */
export const CHECK_LABELS: Record<string, string> = {
  foundingDate: "Founding Date",
  fundingStage: "Funding Stage",
  website: "Website Validation",
  duplicate: "Duplicate Check",
  linkedin: "LinkedIn Profile",
  cloudflare_account: "Cloudflare Account",
  businessEmail: "Business Email",
  funding: "Funding Verification",
  enterprise: "Enterprise Check",
  badDebt: "Account Standing",
  github: "GitHub Activity",
  socialMedia: "Social Media",
  creditTier: "Credit Tier",
}

/** Friendly progress messages shown to applicants during verification. */
export const CHECK_PROGRESS_MESSAGES: { id: string; label: string }[] = [
  { id: "foundingDate", label: "Checking when you were founded" },
  { id: "fundingStage", label: "Checking funding stage eligibility" },
  { id: "website", label: "Visiting your website" },
  { id: "duplicate", label: "Checking for existing applications" },
  { id: "linkedin", label: "Verifying your LinkedIn profile" },
  { id: "cloudflare_account", label: "Verifying Cloudflare account" },
  { id: "businessEmail", label: "Verifying your business email" },
  { id: "funding", label: "Looking into your funding" },
  { id: "enterprise", label: "Checking account type" },
  { id: "badDebt", label: "Verifying account standing" },
  { id: "github", label: "Reviewing your GitHub activity" },
  { id: "socialMedia", label: "Checking social media presence" },
]

// ─── Free email providers (used in business-email verification) ─────────────

export const FREE_EMAIL_PROVIDERS = [
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.uk",
  "hotmail.com",
  "live.com",
  "outlook.com",
  "msn.com",
  "aol.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "protonmail.com",
  "proton.me",
  "mail.com",
  "zoho.com",
  "yandex.com",
  "gmx.com",
  "gmx.net",
  "fastmail.com",
  "tutanota.com",
  "tuta.com",
  "hey.com",
  "pm.me",
] as const

// ─── Tier 1 VCs (used in investor matching) ─────────────────────────────────

export const TIER1_VCS = [
  "y combinator",
  "yc",
  "a16z",
  "andreessen horowitz",
  "sequoia",
  "sequoia capital",
  "plug and play",
  "plug & play",
  "station f",
  "stationf",
] as const
