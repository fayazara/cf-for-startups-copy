import { createServerFn } from "@tanstack/react-start"
import { env } from "cloudflare:workers"
import { createDb, schema } from "@/db"
import { eq } from "drizzle-orm"
import {
  sendSubmissionConfirmation,
  sendApprovalEmail,
  sendRejectionEmail,
} from "@/server/email"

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
      fundingSource?:
        | "bootstrapped"
        | "angel"
        | "pre_seed"
        | "seed"
        | "series_a"
        | "series_b_plus"
        | null
      fundingAmount?: string | null
      investors?: string | null
      acceleratorId?: string | null
      acceleratorOther?: string | null
      acceleratorBatch?: string | null
      referredBy?: string | null
      promoCode?: string | null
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

    await sendSubmissionConfirmation(
      data.contactName,
      data.contactEmail,
      data.companyName
    )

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
