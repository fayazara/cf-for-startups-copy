import { createServerFn } from "@tanstack/react-start"
import { env } from "cloudflare:workers"
import { createDb, schema } from "@/db"
import { eq } from "drizzle-orm"
import type { FundingSource } from "@/lib/constants"
import { CREDIT_TIERS } from "@/lib/constants"
import {
  sendSubmissionConfirmation,
  sendApprovalEmail,
  sendRejectionEmail,
} from "@/server/email"
import {
  distributeCredits,
  checkNinjaPanelSession,
} from "@/server/ninjapanel"
import {
  convertLead as sfConvertLead,
  findLead as sfFindLead,
  checkSalesforceConnection,
} from "@/server/salesforce"

function getDb() {
  return createDb(env.DB)
}

export const getAccelerators = createServerFn({ method: "GET" }).handler(
  async () => {
    const db = getDb()
    return await db.query.accelerators.findMany({
      orderBy: (acc, { asc }) => [asc(acc.name)],
    })
  }
)

export const getVcPartners = createServerFn({ method: "GET" }).handler(
  async () => {
    const db = getDb()
    return await db.query.vcPartners.findMany({
      orderBy: (vc, { asc }) => [asc(vc.name)],
    })
  }
)

export const submitApplication = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      companyName: string
      website: string
      foundedYear: number
      country?: string | null
      city?: string | null
      address?: string | null
      contactName: string
      contactEmail: string
      accountEmail?: string | null
      linkedinUrl?: string | null
      linkedinAvatarUrl?: string | null
      cloudflareAccountId?: string | null
      cloudflareAccountEmail?: string | null
      cloudflareAccountType?: string | null
      fundingSource?: FundingSource | null
      fundingAmount?: string | null
      investors?: string | null
      acceleratorId?: string | null
      acceleratorOther?: string | null
      acceleratorBatch?: string | null
      referredBy?: string | null
      githubHandle?: string | null
      twitterHandle?: string | null
      companyLinkedinUrl?: string | null
    }) => d
  )
  .handler(async ({ data }) => {
    const db = getDb()
    const [result] = await db
      .insert(schema.applications)
      .values({
        ...data,
        status: "pending",
        verificationStatus: "pending",
      })
      .returning({ id: schema.applications.id })

    // Fire-and-forget — don't let email failures crash submission
    sendSubmissionConfirmation(
      data.contactName,
      data.contactEmail,
      data.companyName
    ).catch((e) => console.error("Failed to send confirmation email:", e))

    return { id: result.id }
  })

export const getApplication = createServerFn({ method: "GET" })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    const db = getDb()
    const app = await db.query.applications.findFirst({
      where: eq(schema.applications.id, id),
    })
    if (!app) throw new Error("Application not found")
    return app
  })

/** Public-facing application status — strips internal fields like credit tiers, AI scores, etc. */
export const getApplicationStatus = createServerFn({ method: "GET" })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    const db = getDb()
    const app = await db.query.applications.findFirst({
      where: eq(schema.applications.id, id),
    })
    if (!app) throw new Error("Application not found")
    return {
      id: app.id,
      companyName: app.companyName,
      website: app.website,
      verificationStatus: app.verificationStatus,
      verificationResult: app.verificationResult,
      status: app.status,
      createdAt: app.createdAt,
    }
  })

export const listApplications = createServerFn({ method: "GET" }).handler(
  async () => {
    const db = getDb()
    return await db.query.applications.findMany({
      orderBy: (app, { desc }) => [
        desc(app.priorityScore),
        desc(app.createdAt),
      ],
    })
  }
)

export const updateApplicationStatus = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      id: string
      status: "approved" | "rejected" | "needs_info" | "in_review"
      creditTier?: number
      notes?: string
    }) => d
  )
  .handler(async ({ data }) => {
    const db = getDb()
    await db
      .update(schema.applications)
      .set({
        status: data.status,
        ...(data.creditTier && { creditTier: data.creditTier }),
        ...(data.notes && { notes: data.notes }),
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.applications.id, data.id))

    if (data.status === "approved" || data.status === "rejected") {
      const app = await db.query.applications.findFirst({
        where: eq(schema.applications.id, data.id),
      })
      if (app) {
        if (data.status === "approved") {
          await sendApprovalEmail(
            app.contactName,
            app.contactEmail,
            app.companyName,
            data.creditTier ?? app.creditTier ?? 0
          )
        } else {
          await sendRejectionEmail(
            app.contactName,
            app.contactEmail,
            app.companyName
          )
        }
      }
    }

    return { success: true }
  })

export const resetVerification = createServerFn({ method: "POST" })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    const db = getDb()
    await db
      .update(schema.applications)
      .set({
        verificationStatus: "pending",
        verificationResult: null,
        verificationSummary: null,
        recommendedTier: null,
        aiScore: null,
        aiSummary: null,
        aiRiskFlags: null,
        aiRecommendation: null,
        priorityScore: null,
        verifiedAt: null,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.applications.id, id))
    return { success: true }
  })

// ─── Credit Distribution ────────────────────────────────────────────────────

/**
 * Distribute credits to a Cloudflare account via NinjaPanel.
 *
 * Flow:
 *   1. Validate the application is approved and has a Cloudflare account
 *   2. Set account_type = "startup" via NinjaPanel
 *   3. Add startup entitlements (3 enterprise zones) via NinjaPanel
 *   4. Add credits (valid for 1 year) via NinjaPanel
 *   5. Update the application record with distribution details
 *
 * The admin's NinjaPanel session cookie is required (forwarded from browser).
 */
export const allocateCredits = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      id: string
      creditAmount: number
      npCookie: string
    }) => d
  )
  .handler(async ({ data }) => {
    const db = getDb()
    const app = await db.query.applications.findFirst({
      where: eq(schema.applications.id, data.id),
    })

    if (!app) throw new Error("Application not found")

    if (app.status !== "approved") {
      return {
        success: false,
        error: "Application must be approved before distributing credits.",
      }
    }

    if (!app.cloudflareAccountId) {
      return {
        success: false,
        error:
          "No Cloudflare account connected. The applicant must connect their Cloudflare account via OAuth.",
      }
    }

    if (app.creditsDistributedAt) {
      return {
        success: false,
        error: `Credits were already distributed on ${app.creditsDistributedAt}.`,
      }
    }

    const validAmounts = CREDIT_TIERS.map((t) => t.value) as readonly number[]
    if (!validAmounts.includes(data.creditAmount)) {
      return {
        success: false,
        error: `Invalid credit amount. Valid amounts: ${validAmounts.map((v) => `$${v.toLocaleString()}`).join(", ")}.`,
      }
    }

    // Distribute credits via NinjaPanel (upgrade + credits)
    const result = await distributeCredits(
      app.cloudflareAccountId,
      data.creditAmount,
      data.npCookie
    )

    if (result.success) {
      await db
        .update(schema.applications)
        .set({
          creditsAllocated: data.creditAmount,
          creditsDistributedAt: new Date().toISOString(),
          enterpriseUpgradedAt: new Date().toISOString(),
          notes: [
            app.notes,
            `[${new Date().toISOString()}] Distributed $${data.creditAmount.toLocaleString()} in credits.`,
          ]
            .filter(Boolean)
            .join("\n"),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(schema.applications.id, data.id))
    }

    return {
      success: result.success,
      statuses: result.statuses,
      error: result.error,
    }
  })

// ─── NinjaPanel Health Check ────────────────────────────────────────────────

/**
 * Check if the admin's NinjaPanel session is still valid.
 */
export const checkNinjaPanel = createServerFn({ method: "POST" })
  .inputValidator((npCookie: string) => npCookie)
  .handler(async ({ data: npCookie }) => {
    const isValid = await checkNinjaPanelSession(npCookie)
    return { connected: isValid }
  })

// ─── Salesforce Integration ─────────────────────────────────────────────────

/**
 * Check if the Salesforce integration is healthy.
 */
export const checkSalesforce = createServerFn({ method: "GET" }).handler(
  async () => {
    const connected = await checkSalesforceConnection()
    return { connected }
  }
)

/**
 * Find and link the Salesforce lead for an application.
 * Searches by contact email first, then by company name.
 */
export const linkSalesforceLead = createServerFn({ method: "POST" })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    const db = getDb()
    const app = await db.query.applications.findFirst({
      where: eq(schema.applications.id, id),
    })

    if (!app) throw new Error("Application not found")

    if (app.salesforceLeadId) {
      return {
        success: true,
        alreadyLinked: true,
        salesforceLeadId: app.salesforceLeadId,
      }
    }

    const lead = await sfFindLead(app.contactEmail, app.companyName)

    if (!lead) {
      return {
        success: false,
        error: `No Salesforce lead found for "${app.contactEmail}" or "${app.companyName}".`,
      }
    }

    await db
      .update(schema.applications)
      .set({
        salesforceLeadId: lead.Id,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.applications.id, id))

    return {
      success: true,
      alreadyLinked: false,
      salesforceLeadId: lead.Id,
      leadName: lead.Name,
      leadCompany: lead.Company,
    }
  })

/**
 * Convert a Salesforce lead to an account.
 *
 * If no lead is linked yet, auto-finds it first.
 * If the lead is already converted in Salesforce, updates the account's
 * Contract_Service_Date__c and adds a note. Otherwise returns a redirect
 * URL for the admin to manually convert in Salesforce Lightning.
 */
export const convertSalesforceLead = createServerFn({ method: "POST" })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    const db = getDb()
    let app = await db.query.applications.findFirst({
      where: eq(schema.applications.id, id),
    })

    if (!app) throw new Error("Application not found")

    // Auto-link if not already linked
    if (!app.salesforceLeadId) {
      const lead = await sfFindLead(app.contactEmail, app.companyName)
      if (!lead) {
        return {
          success: false,
          error: `No Salesforce lead found for "${app.contactEmail}" or "${app.companyName}".`,
        }
      }
      await db
        .update(schema.applications)
        .set({
          salesforceLeadId: lead.Id,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(schema.applications.id, id))
      app = { ...app, salesforceLeadId: lead.Id }
    }

    if (app.salesforceConvertedAt) {
      return {
        success: false,
        error: `Already converted on ${app.salesforceConvertedAt}.`,
      }
    }

    const result = await sfConvertLead(app.salesforceLeadId!)

    if (result.success && result.converted) {
      await db
        .update(schema.applications)
        .set({
          salesforceConvertedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(schema.applications.id, id))
    }

    return result
  })
