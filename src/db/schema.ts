import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core"
import { sql } from "drizzle-orm"
import { FUNDING_SOURCES } from "@/lib/constants"

// ─── Applications ───────────────────────────────────────────────────────────

export const applications = sqliteTable("applications", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  // Company info
  companyName: text("company_name").notNull(),
  website: text("website").notNull(),
  foundedYear: integer("founded_year").notNull(),
  country: text("country"),
  city: text("city"),
  address: text("address"),

  // Contact info
  contactName: text("contact_name").notNull(),
  contactEmail: text("contact_email").notNull(),
  accountEmail: text("account_email"),
  linkedinUrl: text("linkedin_url"),
  linkedinAvatarUrl: text("linkedin_avatar_url"),

  // Funding info
  fundingSource: text("funding_source", {
    enum: FUNDING_SOURCES as unknown as [string, ...string[]],
  }),
  fundingAmount: text("funding_amount"),
  investors: text("investors"),

  // Accelerator / Referral
  acceleratorId: text("accelerator_id").references(() => accelerators.id),
  acceleratorOther: text("accelerator_other"),
  acceleratorBatch: text("accelerator_batch"),
  referredBy: text("referred_by"),
  promoCode: text("promo_code"),

  // Cloudflare account
  cloudflareAccountId: text("cloudflare_account_id"),
  cloudflareZoneId: text("cloudflare_zone_id"),
  cloudflareAccountEmail: text("cloudflare_account_email"),
  cloudflareAccountType: text("cloudflare_account_type"),

  // Salesforce
  salesforceLeadId: text("salesforce_lead_id"),
  salesforceAccountId: text("salesforce_account_id"),
  salesforceConvertedAt: text("salesforce_converted_at"),

  // Status & workflow
  status: text("status", {
    enum: ["pending", "in_review", "approved", "rejected", "needs_info"],
  })
    .notNull()
    .default("pending"),
  creditTier: integer("credit_tier"),
  recommendedTier: integer("recommended_tier"),
  creditsAllocated: integer("credits_allocated").notNull().default(0),
  creditsDistributedAt: text("credits_distributed_at"),
  enterpriseUpgradedAt: text("enterprise_upgraded_at"),

  // Agent verification
  verificationStatus: text("verification_status", {
    enum: ["pending", "running", "completed", "failed"],
  })
    .notNull()
    .default("pending"),
  verificationResult: text("verification_result"),
  verificationSummary: text("verification_summary"),
  verifiedAt: text("verified_at"),

  // AI ranking
  aiScore: integer("ai_score"),
  aiSummary: text("ai_summary"),
  aiRiskFlags: text("ai_risk_flags"), // JSON array of { severity, flag, detail }
  aiRecommendation: text("ai_recommendation"), // "approve" | "reject" | "needs_info" with reasoning

  // Social media
  githubHandle: text("github_handle"),
  githubData: text("github_data"), // JSON: profile, repos, contribution calendar
  twitterHandle: text("twitter_handle"),
  companyLinkedinUrl: text("company_linkedin_url"),
  socialMediaData: text("social_media_data"), // JSON: structured social media activity data

  // Priority queue
  priorityScore: integer("priority_score"),

  // Agent session - links to the Durable Object instance
  agentSessionId: text("agent_session_id"),

  // Metadata
  notes: text("notes"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
})

// ─── Accelerators ───────────────────────────────────────────────────────────

export const accelerators = sqliteTable("accelerators", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  code: text("code").unique(),
  tier: text("tier", { enum: ["tier1", "affiliated", "other"] })
    .notNull()
    .default("other"),
  contactEmail: text("contact_email"),
  portfolioUrl: text("portfolio_url"),
  notes: text("notes"),
})

// ─── VC Partners ────────────────────────────────────────────────────────────

export const vcPartners = sqliteTable("vc_partners", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  tier: text("tier", { enum: ["tier1", "network"] }).notNull(),
  aliases: text("aliases", { mode: "json" }).$type<string[]>(),
})

// ─── Type exports ───────────────────────────────────────────────────────────

export type Application = typeof applications.$inferSelect
export type NewApplication = typeof applications.$inferInsert
export type Accelerator = typeof accelerators.$inferSelect
export type NewAccelerator = typeof accelerators.$inferInsert
export type VCPartner = typeof vcPartners.$inferSelect
export type NewVCPartner = typeof vcPartners.$inferInsert
