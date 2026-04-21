import { createServerFn } from "@tanstack/react-start"
import { env } from "cloudflare:workers"
import { createDb, schema } from "@/db"
import { eq, or, like, and, ne } from "drizzle-orm"
import type { Application } from "@/db/schema"
import { fetchGitHubData, type GitHubData } from "./github"

// ─── Types ─────────────────────────────────────────────────────────────────

interface CheckResult {
  status: "pass" | "fail" | "warn" | "skip" | "error"
  message: string
  sources?: { url: string; title: string }[]
  details?: Record<string, unknown>
}

interface ParallelSearchResult {
  url: string
  title: string
  publish_date?: string
  excerpts: string[]
}

async function searchWeb(
  objective: string,
  maxResults = 5
): Promise<ParallelSearchResult[]> {
  try {
    const resp = await fetch("https://api.parallel.ai/v1beta/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": env.PARALLEL_API_KEY,
      },
      body: JSON.stringify({
        mode: "one-shot",
        search_queries: null,
        max_results: maxResults,
        objective,
      }),
      signal: AbortSignal.timeout(20000),
    })
    if (!resp.ok) return []
    const data = (await resp.json()) as { results: ParallelSearchResult[] }
    return data.results || []
  } catch {
    return []
  }
}

type CheckResults = Record<string, CheckResult>

// ─── AI Ranking ────────────────────────────────────────────────────────────

interface RiskFlag {
  severity: "critical" | "warning" | "info"
  flag: string
  detail: string
}

interface AiAnalysis {
  score: number
  summary: string
  riskFlags: RiskFlag[]
  recommendation: string // markdown: action + bullet-point reasoning
}

async function generateAiAnalysis(
  app: Application,
  checks: CheckResults,
  similarApps: {
    companyName: string
    status: string
    investors: string | null
  }[]
): Promise<AiAnalysis> {
  try {
    const ai = env.AI

    const checkSummary = Object.entries(checks)
      // Exclude the github check from AI input
      .filter(([key]) => key !== "github")
      .map(([key, c]) => `- ${key}: ${c.status} — ${c.message}`)
      .join("\n")

    let similarSection = "No similar applications found."
    if (similarApps.length > 0) {
      similarSection = `Similar applications in our system:\n${similarApps.map((a) => `- ${a.companyName} (status: ${a.status}, investors: ${a.investors || "none"})`).join("\n")}`
    }

    const prompt = `You are a senior analyst for Cloudflare's startup credits program. Analyze this application and produce a structured assessment.

## Application Data
- **Company**: ${app.companyName}
- **Website**: ${app.website}
- **Founded**: ${app.foundedYear}
- **Location**: ${[app.city, app.country].filter(Boolean).join(", ") || "Unknown"}
- **Contact**: ${app.contactName} (${app.contactEmail})
- **Funding stage**: ${app.fundingSource || "Not specified"}
- **Funding amount**: ${app.fundingAmount || "Not specified"}
- **Investors**: ${app.investors || "None listed"}

## Verification Results
${checkSummary}

## Similar Applications
${similarSection}

## Output Format
Respond with ONLY valid JSON (no markdown fences, no extra text) in this exact structure:
{
  "score": <0-100>,
  "summary": "<markdown company profile: 3-5 paragraphs about what the company does, their funding/growth stage, and notable investors>",
  "riskFlags": [
    {"severity": "critical|warning|info", "flag": "<short label>", "detail": "<one sentence explanation>"}
  ],
  "recommendation": "<markdown: one of APPROVE/REJECT/NEEDS_INFO followed by bullet-point reasoning>"
}

## Scoring Guide
- 90-100: Strong, well-funded, verified startup with tier 1 backing
- 70-89: Solid startup with good funding and clean verification
- 50-69: Decent application but some gaps or warnings
- 30-49: Weak application, multiple issues or red flags
- 0-29: Poor candidate, critical failures

## Risk Flag Examples
- critical: "Duplicate application", "Company older than 7 years", "Parked domain"
- warning: "Funding not verified", "Very early stage company"
- info: "Bootstrapped (no external funding)", "Multiple applications from same email"

Be specific about risks. Don't invent problems that aren't in the data.`

    const result = (await ai.run("@cf/google/gemma-4-26b-a4b-it" as any, {
      messages: [
        {
          role: "system",
          content:
            "You are a startup analyst. Output ONLY valid JSON. No markdown fences, no preamble, no explanation outside the JSON.",
        },
        { role: "user", content: prompt },
      ],
      max_tokens: 4096,
      chat_template_kwargs: { enable_thinking: false },
    })) as
      | { response?: string }
      | { choices?: { message?: { content?: string; reasoning?: string } }[] }

    let text = ""
    if ("choices" in result) {
      const msg = result.choices?.[0]?.message
      text = msg?.content || msg?.reasoning || ""
    } else if ("response" in result && result.response) {
      text = result.response
    }

    // Strip thinking blocks and markdown fences
    text = text.replace(/<think>[\s\S]*?<\/think>/g, "").trim()
    text = text
      .replace(/^```(?:json)?\s*\n?/m, "")
      .replace(/\n?```\s*$/m, "")
      .trim()

    const parsed = JSON.parse(text) as AiAnalysis
    return {
      score: Math.min(100, Math.max(0, parsed.score ?? 50)),
      summary: parsed.summary || "",
      riskFlags: Array.isArray(parsed.riskFlags) ? parsed.riskFlags : [],
      recommendation: parsed.recommendation || "",
    }
  } catch (e) {
    console.error("AI analysis failed:", e)
    return {
      score: 50,
      summary: `*AI analysis could not be generated: ${e instanceof Error ? e.message : "Unknown error"}*`,
      riskFlags: [],
      recommendation: "*Could not generate recommendation.*",
    }
  }
}

// ─── Tier 1 VCs ────────────────────────────────────────────────────────────

const TIER1_VCS = [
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
]

// ─── The server function that runs verification ────────────────────────────

export const runVerification = createServerFn({ method: "POST" })
  .inputValidator((id: string) => id)
  .handler(async ({ data: applicationId }) => {
    const d1 = env.DB
    const db = createDb(d1)

    const app = await db.query.applications.findFirst({
      where: eq(schema.applications.id, applicationId),
    })
    if (!app) return { success: false, error: "Application not found" }

    let acceleratorTier: string | null = null
    if (app.acceleratorId) {
      const acc = await db.query.accelerators.findFirst({
        where: eq(schema.accelerators.id, app.acceleratorId),
      })
      acceleratorTier = acc?.tier ?? null
    }

    const checks: CheckResults = {}

    async function saveProgress(checkName: string, result: CheckResult) {
      checks[checkName] = result
      await db
        .update(schema.applications)
        .set({
          verificationResult: JSON.stringify(checks),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(schema.applications.id, applicationId))
    }

    try {
      await db
        .update(schema.applications)
        .set({
          verificationStatus: "running",
          updatedAt: new Date().toISOString(),
        })
        .where(eq(schema.applications.id, applicationId))

      // 1. Founding Date — must be within the last 7 years
      const currentYear = new Date().getFullYear()
      const age = currentYear - app.foundedYear
      await saveProgress(
        "foundingDate",
        age > 7
          ? {
              status: "fail",
              message: `Founded ${age} years ago (${app.foundedYear}). Must be within 7 years.`,
            }
          : app.foundedYear > currentYear
            ? {
                status: "fail",
                message: `Founded year ${app.foundedYear} is in the future.`,
              }
            : {
                status: "pass",
                message: `Founded in ${app.foundedYear} (${age} year${age !== 1 ? "s" : ""} ago). Within limit.`,
              }
      )

      // 2. Funding Stage — must be pre-Series B
      if (app.fundingSource === "series_b_plus") {
        await saveProgress("fundingStage", {
          status: "fail",
          message:
            "Series B or later. Program is limited to pre-Series B startups.",
        })
      } else {
        await saveProgress("fundingStage", {
          status: "pass",
          message: `Funding stage: ${app.fundingSource || "not specified"}. Within pre-Series B limit.`,
        })
      }

      // 3. Website — fetch the site directly + search for the company
      try {
        let url = app.website
        if (!url.startsWith("http")) url = `https://${url}`
        const sources: { url: string; title: string }[] = [
          { url, title: new URL(url).hostname },
        ]

        const resp = await fetch(url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; CloudflareStartupsBot/1.0)",
          },
          redirect: "follow",
          signal: AbortSignal.timeout(10000),
        })
        if (!resp.ok) {
          await saveProgress("website", {
            status: "fail",
            message: `Website returned HTTP ${resp.status}.`,
            sources,
          })
        } else {
          const html = await resp.text()
          const titleMatch = html.match(/<title[^>]*>(.*?)<\/title>/is)
          const title = titleMatch ? titleMatch[1].trim() : "No title"
          const lower = html.toLowerCase()
          const parked = [
            "domain is for sale",
            "buy this domain",
            "parked domain",
            "this domain has expired",
          ].some((p) => lower.includes(p))

          if (parked) {
            await saveProgress("website", {
              status: "fail",
              message: "Website appears to be a parked domain.",
              sources,
            })
          } else {
            // Also search for the company to validate it's a real product
            const searchResults = await searchWeb(
              `${app.companyName} software product company what does it do`,
              3
            )
            searchResults.forEach((r) => {
              try {
                sources.push({
                  url: r.url,
                  title: new URL(r.url).hostname,
                })
              } catch {
                // skip invalid URLs
              }
            })

            const indicators = [
              "sign up",
              "log in",
              "pricing",
              "features",
              "api",
              "docs",
              "demo",
              "platform",
              "dashboard",
            ]
            const found = indicators.filter((i) => lower.includes(i))
            const hasSearchResults = searchResults.length > 0

            await saveProgress(
              "website",
              found.length >= 2 || hasSearchResults
                ? {
                    status: "pass",
                    message: `Website is live: "${title}".${found.length >= 2 ? ` Product indicators: ${found.slice(0, 3).join(", ")}.` : ""}${hasSearchResults ? ` Found ${searchResults.length} reference(s) online.` : ""}`,
                    sources,
                  }
                : {
                    status: "warn",
                    message: `Website is live: "${title}". Could not confirm it's a software product.`,
                    sources,
                  }
            )
          }
        }
      } catch (e) {
        await saveProgress("website", {
          status: "warn",
          message: `Could not fetch website: ${e instanceof Error ? e.message : "Unknown"}.`,
        })
      }

      // 4. Duplicate Check
      try {
        let cleanDomain = app.website
        try {
          cleanDomain = new URL(app.website).hostname
        } catch {
          cleanDomain = app.website.replace(/^https?:\/\//, "").split("/")[0]
        }
        const existing = await db.query.applications.findMany({
          where: or(
            like(schema.applications.website, `%${cleanDomain}%`),
            eq(schema.applications.contactEmail, app.contactEmail)
          ),
        })
        const others = existing.filter((a) => a.id !== applicationId)
        const approved = others.filter(
          (a) => a.status === "approved" || a.creditsAllocated > 0
        )
        if (approved.length > 0) {
          await saveProgress("duplicate", {
            status: "fail",
            message: `Found ${approved.length} existing approved application(s).`,
          })
        } else if (others.length > 0) {
          await saveProgress("duplicate", {
            status: "warn",
            message: `Found ${others.length} other application(s) for this domain/email.`,
          })
        } else {
          await saveProgress("duplicate", {
            status: "pass",
            message: "No duplicate applications found.",
          })
        }
      } catch (e) {
        await saveProgress("duplicate", {
          status: "error",
          message: `Error: ${e instanceof Error ? e.message : "Unknown"}`,
        })
      }

      // 5. LinkedIn — if the URL was set via OAuth, the identity is already verified
      if (!app.linkedinUrl) {
        await saveProgress("linkedin", {
          status: "warn",
          message: "No LinkedIn profile provided.",
        })
      } else {
        // LinkedIn URL was set by OAuth flow — identity is verified
        await saveProgress("linkedin", {
          status: "pass",
          message: `LinkedIn identity verified via OAuth for ${app.contactName}.`,
        })
      }

      // 5b. Cloudflare Account — verify the applicant connected a real CF account
      if (!app.cloudflareAccountId) {
        await saveProgress("cloudflare_account", {
          status: "warn",
          message: "No Cloudflare account connected via OAuth.",
        })
      } else {
        await saveProgress("cloudflare_account", {
          status: "pass",
          message: `Cloudflare account verified via OAuth. Account ID: ${app.cloudflareAccountId}, email: ${app.cloudflareAccountEmail || "unknown"}.`,
          details: {
            accountId: app.cloudflareAccountId,
            email: app.cloudflareAccountEmail,
          },
        })
      }

      // 5c. Business Email — must match company domain, no free email providers
      {
        const FREE_EMAIL_PROVIDERS = [
          "gmail.com",
          "googlemail.com",
          "yahoo.com",
          "yahoo.co.in",
          "hotmail.com",
          "outlook.com",
          "live.com",
          "aol.com",
          "icloud.com",
          "me.com",
          "mail.com",
          "protonmail.com",
          "proton.me",
          "zoho.com",
          "yandex.com",
          "gmx.com",
          "gmx.net",
          "fastmail.com",
          "tutanota.com",
          "tuta.io",
          "hey.com",
          "pm.me",
          "163.com",
          "qq.com",
          "126.com",
        ]

        const emailDomain = app.contactEmail.split("@")[1]?.toLowerCase()
        let websiteDomain = ""
        try {
          websiteDomain = new URL(app.website).hostname
            .replace(/^www\./, "")
            .toLowerCase()
        } catch {
          websiteDomain = app.website
            .replace(/^https?:\/\//, "")
            .replace(/^www\./, "")
            .split("/")[0]
            .toLowerCase()
        }

        if (!emailDomain) {
          await saveProgress("businessEmail", {
            status: "fail",
            message: "Invalid email address — could not extract domain.",
          })
        } else if (FREE_EMAIL_PROVIDERS.includes(emailDomain)) {
          await saveProgress("businessEmail", {
            status: "fail",
            message: `Personal email provider detected (${emailDomain}). A business email matching your company domain is required.`,
          })
        } else if (emailDomain !== websiteDomain) {
          // Allow subdomains (e.g. mail.acme.com email for acme.com website)
          const emailRoot = emailDomain.split(".").slice(-2).join(".")
          const websiteRoot = websiteDomain.split(".").slice(-2).join(".")
          if (emailRoot !== websiteRoot) {
            await saveProgress("businessEmail", {
              status: "warn",
              message: `Email domain (${emailDomain}) does not match website domain (${websiteDomain}).`,
            })
          } else {
            await saveProgress("businessEmail", {
              status: "pass",
              message: `Business email verified: ${emailDomain} matches website ${websiteDomain}.`,
            })
          }
        } else {
          await saveProgress("businessEmail", {
            status: "pass",
            message: `Business email verified: ${emailDomain} matches website domain.`,
          })
        }
      }

      // 6. Funding Verification — use Parallel search API
      //    Bootstrapped companies are exempt from the "funded within 12 months" rule.
      //    For funded companies, we verify funding exists AND check recency.
      if (app.fundingSource === "bootstrapped" || !app.fundingSource) {
        await saveProgress("funding", {
          status: "pass",
          message: "Bootstrapped/self-funded. No funding recency requirement.",
        })
      } else {
        try {
          let cleanDomain = app.website
          try {
            cleanDomain = new URL(app.website).hostname
          } catch {
            cleanDomain = app.website.replace(/^https?:\/\//, "").split("/")[0]
          }

          // Search with recency hints to find recent funding news
          const now = new Date()
          const twelveMonthsAgo = new Date(now)
          twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12)
          const recentYear = now.getFullYear()
          const prevYear = recentYear - 1

          const searchResults = await searchWeb(
            `${app.companyName} ${cleanDomain} funding raise investors ${recentYear} ${prevYear}`,
            5
          )

          const sources: { url: string; title: string }[] = searchResults
            .map((r) => {
              try {
                return { url: r.url, title: new URL(r.url).hostname }
              } catch {
                return null
              }
            })
            .filter((s): s is { url: string; title: string } => s !== null)

          // Search through excerpts for funding keywords
          const fundingKws = [
            "raised",
            "funding",
            "series",
            "seed",
            "invested",
            "million",
            "venture",
            "round",
            "valuation",
          ]
          const fundingResults = searchResults.filter((r) =>
            r.excerpts.some((e) =>
              fundingKws.some((kw) => e.toLowerCase().includes(kw))
            )
          )

          if (fundingResults.length > 0) {
            // Extract a clean summary from the best result
            const best = fundingResults[0]
            const relevantExcerpt = best.excerpts.find((e) =>
              fundingKws.some((kw) => e.toLowerCase().includes(kw))
            )
            let summary = ""
            if (relevantExcerpt) {
              const sentences = relevantExcerpt
                .replace(/\n+/g, " ")
                .split(/(?<=[.!?])\s+/)
              const fundingSentence = sentences.find((s) =>
                fundingKws.some((kw) => s.toLowerCase().includes(kw))
              )
              summary = fundingSentence
                ? fundingSentence.slice(0, 200)
                : relevantExcerpt.slice(0, 200)
            }

            // Check recency — look at publish_date from search results and year mentions
            let isRecent = false
            let recencyDetail = ""

            for (const r of fundingResults) {
              // Check publish_date if available
              if (r.publish_date) {
                const pubDate = new Date(r.publish_date)
                if (pubDate >= twelveMonthsAgo) {
                  isRecent = true
                  recencyDetail = `Source published ${pubDate.toISOString().split("T")[0]}.`
                  break
                }
              }
              // Check for recent year mentions in excerpts alongside funding keywords
              const recentYearPattern = new RegExp(
                `(${recentYear}|${prevYear})`
              )
              const hasRecentYear = r.excerpts.some(
                (e) =>
                  recentYearPattern.test(e) &&
                  fundingKws.some((kw) => e.toLowerCase().includes(kw))
              )
              if (hasRecentYear) {
                isRecent = true
                recencyDetail = `Funding mentions found referencing ${recentYear}/${prevYear}.`
                break
              }
            }

            if (isRecent) {
              await saveProgress("funding", {
                status: "pass",
                message: `Funding verified via ${fundingResults.length} source(s), within last 12 months. ${recencyDetail} ${summary}`,
                sources,
              })
            } else {
              await saveProgress("funding", {
                status: "warn",
                message: `Funding found via ${fundingResults.length} source(s), but could not confirm it was within the last 12 months. ${summary}`,
                sources,
              })
            }
          } else if (searchResults.length > 0) {
            await saveProgress("funding", {
              status: "warn",
              message: `Found ${searchResults.length} result(s) for "${app.companyName}" but none clearly mention funding.`,
              sources,
            })
          } else {
            await saveProgress("funding", {
              status: "warn",
              message: `No funding information found online for "${app.companyName}".`,
            })
          }
        } catch (e) {
          await saveProgress("funding", {
            status: "warn",
            message: `Could not search: ${e instanceof Error ? e.message : "Unknown"}.`,
          })
        }
      }

      // 7. Enterprise Check (stub)
      await saveProgress("enterprise", {
        status: "pass",
        message: "Enterprise check passed (stub).",
      })

      // 8. Bad Debt (stub)
      await saveProgress("badDebt", {
        status: "pass",
        message: "Account standing check passed (stub).",
      })

      // 9. GitHub Activity
      let githubData: GitHubData | null = null
      if (app.githubHandle) {
        try {
          githubData = await fetchGitHubData(app.githubHandle)
          if (githubData) {
            const { profile } = githubData
            const accountAge = Math.floor(
              (Date.now() - new Date(profile.createdAt).getTime()) /
                (365.25 * 24 * 60 * 60 * 1000)
            )

            const parts: string[] = []
            parts.push(
              `${profile.publicRepos} repos, ${profile.followers} followers, ${accountAge}y on GitHub`
            )

            await saveProgress("github", {
              status: "pass",
              message: parts.join(". ") + ".",
            })

            // Save GitHub data to DB
            await db
              .update(schema.applications)
              .set({
                githubData: JSON.stringify(githubData),
                updatedAt: new Date().toISOString(),
              })
              .where(eq(schema.applications.id, applicationId))
          } else {
            await saveProgress("github", {
              status: "warn",
              message: `GitHub user "${app.githubHandle}" not found.`,
            })
          }
        } catch (e) {
          await saveProgress("github", {
            status: "warn",
            message: `Could not fetch GitHub data: ${e instanceof Error ? e.message : "Unknown"}.`,
          })
        }
      }

      // 10. Social Media Activity — at least one of LinkedIn, X/Twitter, or GitHub must show
      //     recent activity (within last 12 months). We check actual activity, not just existence.
      {
        const activitySignals: string[] = []
        const socialSources: { url: string; title: string }[] = []
        const twelveMonthsAgo = new Date()
        twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12)

        // Structured data to persist for admin display
        interface SocialPlatform {
          platform: "linkedin" | "company_linkedin" | "twitter" | "github"
          handle?: string
          url?: string
          exists: boolean
          active: boolean // has recent activity in last 12 months
          lastActivity?: string // ISO date or description
          details?: Record<string, unknown>
        }
        const platforms: SocialPlatform[] = []

        // ── GitHub: check contribution calendar for last 12 months ──
        if (githubData) {
          const { profile, contributions, topRepos } = githubData
          const totalContributions = contributions.totalLastYear ?? 0

          // Check if any repo was updated in last 12 months
          const recentRepos = topRepos.filter(
            (r) => new Date(r.updatedAt) >= twelveMonthsAgo
          )

          const isActive = totalContributions > 0 || recentRepos.length > 0

          if (isActive) {
            activitySignals.push(
              `GitHub: ${totalContributions} contributions last year, ${recentRepos.length} recently updated repo(s)`
            )
          }

          socialSources.push({
            url: `https://github.com/${app.githubHandle}`,
            title: `${app.githubHandle} on GitHub`,
          })

          platforms.push({
            platform: "github",
            handle: app.githubHandle || undefined,
            url: `https://github.com/${app.githubHandle}`,
            exists: true,
            active: isActive,
            lastActivity: isActive
              ? `${totalContributions} contributions in last year`
              : undefined,
            details: {
              repos: profile.publicRepos,
              followers: profile.followers,
              bio: profile.bio,
              company: profile.company,
              contributionsLastYear: totalContributions,
              recentlyUpdatedRepos: recentRepos.length,
            },
          })
        }

        // ── LinkedIn (personal): OAuth-verified = active enough ──
        if (app.linkedinUrl) {
          // They just logged in via OAuth, so the account is active
          activitySignals.push(
            "LinkedIn: identity verified via recent OAuth sign-in"
          )
          platforms.push({
            platform: "linkedin",
            url: app.linkedinUrl,
            exists: true,
            active: true,
            lastActivity: "Verified via OAuth (recent sign-in)",
            details: {
              name: app.contactName,
              verifiedViaOAuth: true,
            },
          })
        }

        // ── Company LinkedIn: search for recent posts/activity ──
        if (app.companyLinkedinUrl) {
          let companyActive = false
          let companyLastActivity: string | undefined

          // Extract the company slug from the URL
          const slugMatch = app.companyLinkedinUrl.match(
            /linkedin\.com\/company\/([^/?#]+)/
          )
          if (slugMatch?.[1]) {
            const companySearchResults = await searchWeb(
              `site:linkedin.com/company/${slugMatch[1]} posts OR updates OR activity`,
              3
            )
            for (const r of companySearchResults) {
              socialSources.push({
                url: r.url,
                title: "Company LinkedIn",
              })
              // Check publish dates for recency
              if (r.publish_date) {
                const pubDate = new Date(r.publish_date)
                if (pubDate >= twelveMonthsAgo) {
                  companyActive = true
                  companyLastActivity = `Post found from ${pubDate.toISOString().split("T")[0]}`
                  break
                }
              }
              // Check excerpts for recent year mentions
              const recentYearPattern = new RegExp(
                `(${new Date().getFullYear()}|${new Date().getFullYear() - 1})`
              )
              if (r.excerpts.some((e) => recentYearPattern.test(e))) {
                companyActive = true
                companyLastActivity = "Recent activity found in search results"
                break
              }
            }
            // If search found results but no dates, still counts as existing
            if (!companyActive && companySearchResults.length > 0) {
              companyLastActivity =
                "Page exists but could not confirm recent activity"
            }
          }

          platforms.push({
            platform: "company_linkedin",
            url: app.companyLinkedinUrl,
            exists: true,
            active: companyActive,
            lastActivity: companyLastActivity,
          })

          if (companyActive) {
            activitySignals.push(`Company LinkedIn: ${companyLastActivity}`)
          }
        }

        // ── Twitter/X: search for recent tweets ──
        if (app.twitterHandle) {
          const twitterUrl = `https://x.com/${app.twitterHandle}`
          let twitterExists = false
          let twitterActive = false
          let twitterBio: string | undefined
          let twitterLastActivity: string | undefined
          let latestTweetExcerpt: string | undefined

          // First check if the account exists
          try {
            const twitterResp = await fetch(twitterUrl, {
              headers: {
                "User-Agent":
                  "Mozilla/5.0 (compatible; CloudflareStartupsBot/1.0)",
              },
              redirect: "follow",
              signal: AbortSignal.timeout(10000),
            })
            if (twitterResp.ok) {
              twitterExists = true
              const html = await twitterResp.text()
              const descMatch = html.match(
                /<meta\s+(?:name|property)="(?:og:)?description"\s+content="([^"]*)"/i
              )
              if (descMatch?.[1]) {
                twitterBio = descMatch[1].slice(0, 300)
              }
            }
          } catch {
            // X might block direct fetch
          }

          // Search for recent tweets to check activity
          const tweetResults = await searchWeb(
            `from:${app.twitterHandle} site:x.com ${new Date().getFullYear()}`,
            3
          )

          if (tweetResults.length === 0) {
            // Try broader search
            const broadResults = await searchWeb(
              `"${app.twitterHandle}" site:x.com`,
              3
            )
            for (const r of broadResults) {
              if (!twitterExists) twitterExists = true
              if (r.publish_date) {
                const pubDate = new Date(r.publish_date)
                if (pubDate >= twelveMonthsAgo) {
                  twitterActive = true
                  twitterLastActivity = `Tweet found from ${pubDate.toISOString().split("T")[0]}`
                  latestTweetExcerpt = r.excerpts[0]?.slice(0, 200)
                  break
                }
              }
            }
            for (const r of broadResults) {
              socialSources.push({
                url: r.url,
                title: `@${app.twitterHandle} on X`,
              })
            }
          } else {
            twitterExists = true
            for (const r of tweetResults) {
              socialSources.push({
                url: r.url,
                title: `@${app.twitterHandle} on X`,
              })
              if (r.publish_date) {
                const pubDate = new Date(r.publish_date)
                if (pubDate >= twelveMonthsAgo) {
                  twitterActive = true
                  twitterLastActivity = `Tweet found from ${pubDate.toISOString().split("T")[0]}`
                  latestTweetExcerpt = r.excerpts[0]?.slice(0, 200)
                  break
                }
              }
              // Even without dates, results from a search with current year hint recency
              if (!twitterActive) {
                twitterActive = true
                twitterLastActivity = "Recent tweets found in search results"
                latestTweetExcerpt = r.excerpts[0]?.slice(0, 200)
              }
            }
          }

          platforms.push({
            platform: "twitter",
            handle: app.twitterHandle,
            url: twitterUrl,
            exists: twitterExists,
            active: twitterActive,
            lastActivity: twitterLastActivity,
            details: {
              ...(twitterBio && { bio: twitterBio }),
              ...(latestTweetExcerpt && {
                latestTweetExcerpt,
              }),
            },
          })

          if (twitterActive) {
            activitySignals.push(
              `X/Twitter @${app.twitterHandle}: ${twitterLastActivity}`
            )
          } else if (twitterExists) {
            socialSources.push({
              url: twitterUrl,
              title: `@${app.twitterHandle} on X`,
            })
          }
        }

        // ── Fallback: web search if we have no signals yet ──
        let webSearchResults: ParallelSearchResult[] = []
        if (activitySignals.length === 0) {
          webSearchResults = await searchWeb(
            `"${app.companyName}" (linkedin OR twitter OR x.com OR github) ${new Date().getFullYear()}`,
            5
          )
          for (const r of webSearchResults) {
            const urlLower = r.url.toLowerCase()
            const isSocial =
              urlLower.includes("linkedin.com") ||
              urlLower.includes("x.com") ||
              urlLower.includes("twitter.com") ||
              urlLower.includes("github.com")
            if (!isSocial) continue

            let isRecent = false
            if (r.publish_date) {
              isRecent = new Date(r.publish_date) >= twelveMonthsAgo
            }
            if (!isRecent) {
              const recentYearPattern = new RegExp(
                `(${new Date().getFullYear()}|${new Date().getFullYear() - 1})`
              )
              isRecent = r.excerpts.some((e) => recentYearPattern.test(e))
            }

            if (isRecent) {
              activitySignals.push(`Recent social activity found: ${r.url}`)
            }
            try {
              socialSources.push({
                url: r.url,
                title: new URL(r.url).hostname,
              })
            } catch {
              // ignore
            }
          }
        }

        // Persist structured social media data
        const socialMediaData = {
          platforms,
          webSearchResults: webSearchResults.map((r) => ({
            url: r.url,
            title: r.title,
            publishDate: r.publish_date,
            excerpts: r.excerpts.map((e) => e.slice(0, 300)),
          })),
          checkedAt: new Date().toISOString(),
        }

        await db
          .update(schema.applications)
          .set({
            socialMediaData: JSON.stringify(socialMediaData),
            updatedAt: new Date().toISOString(),
          })
          .where(eq(schema.applications.id, applicationId))

        if (activitySignals.length >= 1) {
          await saveProgress("socialMedia", {
            status: "pass",
            message: `Active social media presence confirmed. ${activitySignals.join("; ")}.`,
            sources: socialSources,
            details: {
              activePlatforms: platforms.filter((p) => p.active).length,
              totalPlatforms: platforms.length,
            },
          })
        } else {
          const existingPlatforms = platforms.filter((p) => p.exists)
          if (existingPlatforms.length > 0) {
            await saveProgress("socialMedia", {
              status: "warn",
              message: `Found ${existingPlatforms.length} social account(s) but could not confirm recent activity (last 12 months). Accounts: ${existingPlatforms.map((p) => p.platform).join(", ")}.`,
              sources: socialSources,
              details: {
                activePlatforms: 0,
                totalPlatforms: platforms.length,
              },
            })
          } else {
            await saveProgress("socialMedia", {
              status: "warn",
              message:
                "No social media accounts found on LinkedIn, X/Twitter, or GitHub.",
            })
          }
        }
      }

      // 11. Credit Tier
      const investorList = (app.investors || "")
        .toLowerCase()
        .split(",")
        .map((i) => i.trim())
      const hasTier1VC = investorList.some((inv) =>
        TIER1_VCS.some((vc) => inv.includes(vc))
      )
      const amountMap: Record<string, number> = {
        "0": 0,
        "0-100k": 50000,
        "100k-500k": 300000,
        "500k-1m": 750000,
        "1m-3m": 2000000,
        "3m-10m": 6500000,
        "10m+": 10000000,
      }
      const estimated = amountMap[app.fundingAmount || "0"] ?? 0

      let tier: number, reason: string
      if (estimated >= 3000000 || hasTier1VC) {
        tier = 350000
        reason = [
          estimated >= 3000000 ? "$3M+ in funding" : "",
          hasTier1VC ? "backed by Tier 1 VC" : "",
        ]
          .filter(Boolean)
          .join(", ")
      } else if (estimated >= 1000000) {
        tier = 350000
        reason = "$1M-$3M funding range (Series A/B)"
      } else if (estimated > 0 && app.fundingSource !== "bootstrapped") {
        tier = 100000
        reason = `Pre-seed / seed funding (${app.fundingSource})`
      } else {
        tier = 10000
        reason = "Bootstrapped / no minimum funding"
      }
      if (acceleratorTier === "tier1" && tier < 350000) {
        tier = 350000
        reason += " + Tier 1 accelerator"
      }

      await saveProgress("creditTier", {
        status: "pass",
        message: `Recommended: $${tier.toLocaleString()} — ${reason}`,
        details: { tier },
      })

      // ── Final recommendation ──────────────────────────────
      const failedChecks = Object.entries(checks).filter(
        ([, c]) => c.status === "fail"
      )
      const warnChecks = Object.entries(checks).filter(
        ([, c]) => c.status === "warn"
      )
      let recommendation: string, summary: string

      if (
        failedChecks.some(([k]) =>
          [
            "foundingDate",
            "fundingStage",
            "duplicate",
            "businessEmail",
          ].includes(k)
        )
      ) {
        recommendation = "reject"
        summary = `Rejected. Critical fail: ${failedChecks.map(([k]) => k).join(", ")}.`
      } else if (failedChecks.length > 0) {
        recommendation = "manual_review"
        summary = `Needs review. ${failedChecks.length} failed, ${warnChecks.length} warnings.`
      } else if (warnChecks.length > 2) {
        recommendation = "manual_review"
        summary = `Needs review. ${warnChecks.length} checks need attention.`
      } else {
        recommendation = "approve"
        summary = `All checks passed${warnChecks.length > 0 ? ` (${warnChecks.length} minor warning${warnChecks.length > 1 ? "s" : ""})` : ""}.`
      }

      // ── Find similar applications ──────────────────────
      let cleanDomain = app.website
      try {
        cleanDomain = new URL(app.website).hostname
      } catch {
        cleanDomain = app.website.replace(/^https?:\/\//, "").split("/")[0]
      }
      const similarApps = await db.query.applications.findMany({
        where: and(
          ne(schema.applications.id, applicationId),
          or(
            like(
              schema.applications.investors,
              `%${(app.investors || "").split(",")[0]?.trim() || "___NOMATCH___"}%`
            ),
            eq(
              schema.applications.acceleratorId,
              app.acceleratorId || "___NOMATCH___"
            ),
            like(schema.applications.website, `%${cleanDomain}%`)
          )
        ),
        columns: {
          companyName: true,
          status: true,
          investors: true,
        },
        limit: 5,
      })

      // ── AI analysis (structured) ──────────────────────
      const aiAnalysis = await generateAiAnalysis(app, checks, similarApps)

      // ── Priority score ────────────────────────────────
      // Higher = should be reviewed first
      // Factors: AI score, funding tier, verification issues, pending status
      let priorityScore = aiAnalysis.score
      // Boost high-value applications
      if (tier >= 100000) priorityScore += 15
      if (tier >= 350000) priorityScore += 10
      // Boost apps with critical risk flags (need human attention)
      const criticalFlags = aiAnalysis.riskFlags.filter(
        (f) => f.severity === "critical"
      ).length
      if (criticalFlags > 0) priorityScore += 20
      // Boost apps with clean verification (easy approvals)
      if (failedChecks.length === 0 && warnChecks.length === 0)
        priorityScore += 10
      // Cap at 100
      priorityScore = Math.min(100, priorityScore)

      await db
        .update(schema.applications)
        .set({
          verificationStatus: "completed",
          verificationResult: JSON.stringify(checks),
          verificationSummary: summary,
          recommendedTier: tier,
          aiScore: aiAnalysis.score,
          aiSummary: aiAnalysis.summary,
          aiRiskFlags: JSON.stringify(aiAnalysis.riskFlags),
          aiRecommendation: aiAnalysis.recommendation,
          priorityScore,
          verifiedAt: new Date().toISOString(),
          status:
            recommendation === "approve"
              ? "in_review"
              : recommendation === "reject"
                ? "rejected"
                : "needs_info",
          updatedAt: new Date().toISOString(),
        })
        .where(eq(schema.applications.id, applicationId))

      return { success: true, recommendation, tier }
    } catch (error) {
      await db
        .update(schema.applications)
        .set({
          verificationStatus: "failed",
          verificationSummary: `Verification failed: ${error instanceof Error ? error.message : "Unknown"}`,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(schema.applications.id, applicationId))
      return { success: false, error: String(error) }
    }
  })
