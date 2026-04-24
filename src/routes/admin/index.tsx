import { createFileRoute } from "@tanstack/react-router"
import { useState, useCallback, useMemo, useEffect } from "react"
import {
  TriangleAlert,
  Info,
  ShieldAlert,
  Check,
  CircleDollarSign,
  ExternalLink,
  Loader2,
} from "lucide-react"
import { HugeiconsIcon } from "@hugeicons/react"
import { PanelLeftIcon } from "@hugeicons/core-free-icons"
import Markdown from "react-markdown"
import { GitHubSection } from "@/components/github-heatmap"
import {
  SocialMediaSection,
  type SocialMediaData,
} from "@/components/social-media-section"
import type { GitHubData } from "@/server/github"
import {
  listApplications,
  getApplication,
  updateApplicationStatus,
  resetVerification,
  allocateCredits,
  checkNinjaPanel,
  checkSalesforce,
  linkSalesforceLead,
  convertSalesforceLead,
} from "@/server/applications"
import { runVerification } from "@/server/verify"
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Field, FieldLabel, FieldGroup } from "@/components/ui/field"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ScrollArea } from "@/components/ui/scroll-area"

import { STATUS_CONFIG, CHECK_LABELS, CREDIT_TIERS } from "@/lib/constants"
import { parseVerificationResult, parseRiskFlags } from "@/lib/verification"
import { CheckIconCompact } from "@/components/admin/check-icon"
import { Sources } from "@/components/admin/sources"
import { ScoreCircle } from "@/components/admin/score-circle"
import { LogosCloudflareIcon } from "@/components/cloudflare-logo"

import type { Application } from "@/db/schema"

// ─── NinjaPanel cookie management ───────────────────────────────────────
// The admin must be logged into NinjaPanel. The cookie is stored in
// localStorage and sent along with credit distribution requests.
const NP_COOKIE_KEY = "cf-cookie-np"

function getNpCookie(): string {
  if (typeof window === "undefined") return ""
  return localStorage.getItem(NP_COOKIE_KEY) ?? ""
}

function setNpCookie(cookie: string) {
  if (typeof window !== "undefined") {
    localStorage.setItem(NP_COOKIE_KEY, cookie)
  }
}

export const Route = createFileRoute("/admin/")({
  loader: async () => {
    const applications = await listApplications()
    return { applications: applications as Application[] }
  },
  component: AdminDashboard,
})

// ─── Helpers ────────────────────────────────────────────────────────────

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

function getFaviconUrl(website: string) {
  try {
    const domain = new URL(website).hostname
    return `https://www.google.com/s2/favicons?domain=${domain}&sz=256`
  } catch {
    return null
  }
}

// ─── Sidebar Panel ──────────────────────────────────────────────────────

function SidebarPanel({
  app,
  onClose,
  onUpdate,
  allApplications,
}: {
  app: Application
  onClose: () => void
  onUpdate: (updated: Application) => void
  allApplications: Application[]
}) {
  const [isActioning, setIsActioning] = useState(false)
  const [showApprove, setShowApprove] = useState(false)
  const [tier, setTier] = useState(
    app.recommendedTier ? String(app.recommendedTier) : ""
  )
  const [notes, setNotes] = useState("")

  // Credit distribution state
  const [isDistributing, setIsDistributing] = useState(false)
  const [distributionResult, setDistributionResult] = useState<{
    success: boolean
    error?: string
  } | null>(null)

  // Salesforce state
  const [isLinkingSf, setIsLinkingSf] = useState(false)
  const [isConvertingSf, setIsConvertingSf] = useState(false)
  const [sfResult, setSfResult] = useState<{
    success: boolean
    message?: string
    redirectUrl?: string
  } | null>(null)

  // Find similar applications
  const similarApps = useMemo(() => {
    const investors = (app.investors || "")
      .toLowerCase()
      .split(",")
      .map((i) => i.trim())
      .filter(Boolean)
    let domain = app.website
    try {
      domain = new URL(app.website).hostname
    } catch {
      /* */
    }

    return allApplications
      .filter((other) => {
        if (other.id === app.id) return false
        // Same accelerator
        if (app.acceleratorId && other.acceleratorId === app.acceleratorId)
          return true
        // Shared investors
        const otherInvestors = (other.investors || "").toLowerCase()
        if (investors.some((inv) => inv && otherInvestors.includes(inv)))
          return true
        // Same domain
        try {
          if (new URL(other.website).hostname === domain) return true
        } catch {
          /* */
        }
        // Same contact email
        if (other.contactEmail === app.contactEmail) return true
        return false
      })
      .slice(0, 5)
  }, [app, allApplications])

  const status = STATUS_CONFIG[app.status] ?? STATUS_CONFIG.pending
  const parsedResult = parseVerificationResult(app.verificationResult)

  const tierItems = [
    { label: "Select tier", value: null as string | null },
    ...CREDIT_TIERS.map((t) => ({
      label: t.label,
      value: String(t.value) as string | null,
    })),
  ]

  async function handleAction(
    newStatus: "approved" | "rejected" | "needs_info" | "in_review",
    creditTier?: number
  ) {
    setIsActioning(true)
    try {
      await updateApplicationStatus({
        data: {
          id: app.id,
          status: newStatus,
          creditTier,
          notes: notes || undefined,
        },
      })
      const updated = (await getApplication({ data: app.id })) as Application
      onUpdate(updated)
    } finally {
      setIsActioning(false)
      setShowApprove(false)
    }
  }

  async function handleRerun() {
    setIsActioning(true)
    await resetVerification({ data: app.id })
    await runVerification({ data: app.id })
    const updated = (await getApplication({ data: app.id })) as Application
    onUpdate(updated)
    setIsActioning(false)
  }

  async function handleDistributeCredits() {
    const npCookie = getNpCookie()
    if (!npCookie) {
      setDistributionResult({
        success: false,
        error:
          "NinjaPanel cookie not set. Click the NP button in the header to connect.",
      })
      return
    }

    const amount = app.creditTier
    if (!amount) {
      setDistributionResult({
        success: false,
        error: "No credit tier set. Approve the application with a credit tier first.",
      })
      return
    }

    setIsDistributing(true)
    setDistributionResult(null)
    try {
      const result = await allocateCredits({
        data: { id: app.id, creditAmount: amount, npCookie },
      })
      setDistributionResult({
        success: result.success,
        error: result.error,
      })
      if (result.success) {
        const updated = (await getApplication({
          data: app.id,
        })) as Application
        onUpdate(updated)
      }
    } catch (err) {
      setDistributionResult({
        success: false,
        error: err instanceof Error ? err.message : "Distribution failed",
      })
    } finally {
      setIsDistributing(false)
    }
  }

  async function handleLinkSfLead() {
    setIsLinkingSf(true)
    setSfResult(null)
    try {
      const result = await linkSalesforceLead({ data: app.id })
      if (result.success) {
        const msg = result.alreadyLinked
          ? "Already linked."
          : `Found lead: ${result.leadName} (${result.leadCompany})`
        setSfResult({ success: true, message: msg })
        const updated = (await getApplication({ data: app.id })) as Application
        onUpdate(updated)
      } else {
        setSfResult({ success: false, message: result.error ?? "Not found." })
      }
    } catch (err) {
      setSfResult({
        success: false,
        message: err instanceof Error ? err.message : "Lookup failed",
      })
    } finally {
      setIsLinkingSf(false)
    }
  }

  async function handleConvertSfLead() {
    setIsConvertingSf(true)
    setSfResult(null)
    try {
      const result = await convertSalesforceLead({ data: app.id })
      if (result.success) {
        if (result.converted) {
          setSfResult({ success: true, message: "Lead converted successfully." })
          const updated = (await getApplication({
            data: app.id,
          })) as Application
          onUpdate(updated)
        } else if (result.redirectUrl) {
          setSfResult({
            success: true,
            message: "Lead not yet converted in Salesforce. Click to convert manually:",
            redirectUrl: result.redirectUrl,
          })
        }
      } else {
        setSfResult({
          success: false,
          message: result.error ?? "Conversion failed.",
        })
      }
    } catch (err) {
      setSfResult({
        success: false,
        message: err instanceof Error ? err.message : "Conversion failed",
      })
    } finally {
      setIsConvertingSf(false)
    }
  }

  const favicon = getFaviconUrl(app.website)

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Panel header */}
      <div className="flex h-14 shrink-0 items-center gap-3 px-4">
        {favicon && (
          <div className="flex size-8 items-center justify-center rounded-md bg-white ring-1 ring-gray-200">
            <img src={favicon} alt="" className="size-5 rounded" />
          </div>
        )}
        <span className="flex-1 text-sm font-medium">{app.companyName}</span>
        <Badge variant={status.variant}>{status.label}</Badge>
        <button
          onClick={onClose}
          className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <HugeiconsIcon
            icon={PanelLeftIcon}
            strokeWidth={2}
            className="size-4"
          />
        </button>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-0 px-4 py-3">
          {/* Company */}
          <SidebarSection title="Company">
            <SidebarField
              label="Website"
              value={app.website}
              href={app.website}
            />
            <SidebarField label="Founded" value={String(app.foundedYear)} />
            <SidebarField
              label="Location"
              value={[app.city, app.country].filter(Boolean).join(", ") || null}
            />
          </SidebarSection>

          {/* Contact */}
          <SidebarSection title="Contact">
            {app.linkedinAvatarUrl && (
              <div className="mb-2 flex items-center gap-2.5">
                <Avatar size="lg">
                  <AvatarImage
                    src={app.linkedinAvatarUrl}
                    alt={app.contactName}
                  />
                  <AvatarFallback>
                    {app.contactName.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex flex-col">
                  <span className="text-xs font-medium">{app.contactName}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {app.contactEmail}
                  </span>
                </div>
              </div>
            )}
            {!app.linkedinAvatarUrl && (
              <SidebarField label="Name" value={app.contactName} />
            )}
            <SidebarField label="Email" value={app.contactEmail} />
            <SidebarField
              label="LinkedIn"
              value={app.linkedinUrl ? "Profile" : null}
              href={app.linkedinUrl ?? undefined}
            />
          </SidebarSection>

          {/* Funding */}
          <SidebarSection title="Funding">
            <SidebarField label="Stage" value={app.fundingSource} />
            <SidebarField label="Amount" value={app.fundingAmount} />
            <SidebarField label="Investors" value={app.investors} />
          </SidebarSection>

          {/* Credits */}
          <SidebarSection title="Credits">
            <SidebarField
              label="Recommended"
              value={
                app.recommendedTier
                  ? `$${app.recommendedTier.toLocaleString()}`
                  : "—"
              }
              bold
            />
            <SidebarField
              label="Approved"
              value={
                app.creditTier ? `$${app.creditTier.toLocaleString()}` : "—"
              }
              bold
            />
          </SidebarSection>

          {/* Credit Distribution */}
          {app.status === "approved" && (
            <SidebarSection title="Credit Distribution">
              {app.creditsDistributedAt ? (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-1.5 text-xs text-emerald-600">
                    <Check className="size-3.5" />
                    <span>
                      ${(app.creditsAllocated ?? 0).toLocaleString()} distributed
                    </span>
                  </div>
                  <span className="text-[10px] text-muted-foreground">
                    {formatDate(app.creditsDistributedAt)}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-muted-foreground">
                      Amount: ${(app.creditTier ?? 0).toLocaleString()}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Account: {app.cloudflareAccountId?.slice(0, 8) ?? "none"}
                      ...
                    </span>
                  </div>
                  <Button
                    size="xs"
                    variant="default"
                    onClick={handleDistributeCredits}
                    disabled={
                      isDistributing || !app.creditTier || !app.cloudflareAccountId
                    }
                    className="w-full gap-1.5"
                  >
                    {isDistributing ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <CircleDollarSign className="size-3.5" />
                    )}
                    {isDistributing ? "Distributing..." : "Distribute Credits"}
                  </Button>
                  {!app.creditTier && (
                    <p className="text-[10px] text-amber-600">
                      No credit tier set. Approve with a tier first.
                    </p>
                  )}
                  {!app.cloudflareAccountId && (
                    <p className="text-[10px] text-amber-600">
                      No Cloudflare account connected.
                    </p>
                  )}
                  {distributionResult && (
                    <p
                      className={`text-[10px] ${distributionResult.success ? "text-emerald-600" : "text-destructive"}`}
                    >
                      {distributionResult.success
                        ? "Credits distributed successfully."
                        : distributionResult.error}
                    </p>
                  )}
                </div>
              )}
            </SidebarSection>
          )}

          {/* Salesforce */}
          <SidebarSection title="Salesforce">
            <div className="flex flex-col gap-2">
              {app.salesforceLeadId ? (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-muted-foreground">
                      Lead: {app.salesforceLeadId}
                    </span>
                    {app.salesforceConvertedAt ? (
                      <span className="flex items-center gap-1 text-[10px] text-emerald-600">
                        <Check className="size-3" />
                        Converted
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[10px] text-emerald-600">
                        <Check className="size-3" />
                        Linked
                      </span>
                    )}
                  </div>
                  {!app.salesforceConvertedAt && (
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={handleConvertSfLead}
                      disabled={isConvertingSf}
                      className="w-full gap-1.5"
                    >
                      {isConvertingSf ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : null}
                      {isConvertingSf ? "Converting..." : "Convert Lead"}
                    </Button>
                  )}
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="xs"
                  onClick={handleLinkSfLead}
                  disabled={isLinkingSf}
                  className="w-full gap-1.5"
                >
                  {isLinkingSf ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : null}
                  {isLinkingSf ? "Searching..." : "Find Lead"}
                </Button>
              )}
              {sfResult && (
                <div
                  className={`text-[10px] ${sfResult.success ? "text-emerald-600" : "text-destructive"}`}
                >
                  <p>{sfResult.message}</p>
                  {sfResult.redirectUrl && (
                    <a
                      href={sfResult.redirectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 flex items-center gap-1 text-primary hover:underline"
                    >
                      Open in Salesforce
                      <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </SidebarSection>

          {/* AI Recommendation */}
          {app.aiRecommendation && (
            <div className="border-b py-3">
              <span className="mb-2 block text-xs font-medium text-muted-foreground">
                AI Recommendation
              </span>
              <div className="prose-xs text-xs leading-relaxed text-muted-foreground [&_li]:mb-0.5 [&_p]:mb-1.5 [&_strong]:text-foreground [&_ul]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-3.5">
                <Markdown>{app.aiRecommendation}</Markdown>
              </div>
            </div>
          )}

          {/* AI Risk Flags */}
          {(() => {
            const flags = parseRiskFlags(app.aiRiskFlags)
            if (flags.length === 0) return null
            return (
              <div className="border-b py-3">
                <span className="mb-2 block text-xs font-medium text-muted-foreground">
                  Risk Flags
                </span>
                <div className="flex flex-col gap-2">
                  {flags.map(
                    (
                      f: { severity: string; flag: string; detail: string },
                      i: number
                    ) => (
                      <div key={i} className="flex items-start gap-2">
                        {f.severity === "critical" ? (
                          <ShieldAlert className="mt-1.5 size-3.5 shrink-0 text-destructive" />
                        ) : f.severity === "warning" ? (
                          <TriangleAlert className="mt-1.5 size-3.5 shrink-0 text-amber-600" />
                        ) : (
                          <Info className="mt-1.5 size-3.5 shrink-0 text-blue-500" />
                        )}
                        <div className="min-w-0 flex-1">
                          <span
                            className={`text-xs font-medium ${
                              f.severity === "critical"
                                ? "text-destructive"
                                : f.severity === "warning"
                                  ? "text-amber-600"
                                  : "text-foreground"
                            }`}
                          >
                            {f.flag}
                          </span>
                          <p className="text-xs text-muted-foreground">
                            {f.detail}
                          </p>
                        </div>
                      </div>
                    )
                  )}
                </div>
              </div>
            )
          })()}

          {/* AI Summary */}
          {(app.aiSummary || app.aiScore != null) && (
            <div className="border-b py-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  AI Summary
                </span>
                {app.aiScore != null && (
                  <ScoreCircle score={app.aiScore} size={40} />
                )}
              </div>
              {app.aiSummary && (
                <div className="prose-xs text-xs leading-relaxed text-muted-foreground [&_h1]:mt-2 [&_h1]:mb-1 [&_h1]:text-xs [&_h1]:font-semibold [&_h1]:text-foreground [&_h2]:mt-2 [&_h2]:mb-1 [&_h2]:text-xs [&_h2]:font-semibold [&_h2]:text-foreground [&_h3]:mt-1.5 [&_h3]:mb-0.5 [&_h3]:text-xs [&_h3]:font-medium [&_h3]:text-foreground [&_li]:mb-0.5 [&_ol]:mb-1.5 [&_ol]:list-decimal [&_ol]:pl-3.5 [&_p]:mb-1.5 [&_strong]:text-foreground [&_ul]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-3.5">
                  <Markdown>{app.aiSummary}</Markdown>
                </div>
              )}
            </div>
          )}

          {/* GitHub */}
          {app.githubData &&
            (() => {
              try {
                const ghData = JSON.parse(
                  app.githubData as string
                ) as GitHubData
                return (
                  <div className="border-b py-3">
                    <span className="mb-2 block text-xs font-medium text-muted-foreground">
                      GitHub Activity
                    </span>
                    <GitHubSection data={ghData} />
                  </div>
                )
              } catch {
                return null
              }
            })()}

          {/* Social Media */}
          {app.socialMediaData &&
            (() => {
              try {
                const smData = JSON.parse(
                  app.socialMediaData as string
                ) as SocialMediaData
                return (
                  <div className="border-b py-3">
                    <span className="mb-2 block text-xs font-medium text-muted-foreground">
                      Social Media
                    </span>
                    <SocialMediaSection data={smData} />
                  </div>
                )
              } catch {
                return null
              }
            })()}

          {/* Similar Applications */}
          {similarApps.length > 0 && (
            <div className="border-b py-3">
              <span className="mb-2 block text-xs font-medium text-muted-foreground">
                Similar Applications
              </span>
              <div className="flex flex-col gap-1.5">
                {similarApps.map((other) => {
                  const st = STATUS_CONFIG[other.status] ?? STATUS_CONFIG.pending
                  return (
                    <div
                      key={other.id}
                      className="flex items-center justify-between gap-2 rounded px-1.5 py-1 text-xs transition-colors hover:bg-muted/50"
                    >
                      <div className="min-w-0">
                        <span className="font-medium">{other.companyName}</span>
                        {other.contactEmail === app.contactEmail && (
                          <span className="ml-1 text-muted-foreground">
                            (same email)
                          </span>
                        )}
                      </div>
                      <Badge
                        variant={st.variant}
                        className="shrink-0 text-[9px]"
                      >
                        {st.label}
                      </Badge>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Verification */}
          <div className="py-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Verification
              </span>
              <Button
                variant="outline"
                size="xs"
                onClick={handleRerun}
                disabled={isActioning}
              >
                Re run verification
              </Button>
            </div>
            {parsedResult ? (
              <div className="flex flex-col gap-6">
                {Object.entries(parsedResult).map(([key, check]) => (
                  <div key={key} className="flex items-start gap-4">
                    <CheckIconCompact status={check.status} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium">
                          {CHECK_LABELS[key] || key}
                        </span>
                        <span
                          className={`text-xs ${
                            check.status === "pass"
                              ? "text-emerald-600"
                              : check.status === "fail"
                                ? "text-destructive"
                                : check.status === "warn"
                                  ? "text-amber-600"
                                  : "text-muted-foreground"
                          }`}
                        >
                          {check.status === "pass"
                            ? "Pass"
                            : check.status === "fail"
                              ? "Fail"
                              : check.status === "warn"
                                ? "Review"
                                : check.status}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
                        {check.message}
                      </p>
                      <Sources sources={check.sources} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                {app.verificationStatus === "running"
                  ? "Running..."
                  : "Not yet verified."}
              </p>
            )}
            {app.verificationSummary && (
              <p className="mt-2 text-[11px] text-muted-foreground">
                {app.verificationSummary}
              </p>
            )}
          </div>
        </div>
      </ScrollArea>

      {/* Actions – sticky footer */}
      <div className="shrink-0 border-t px-4 py-2">
        {showApprove ? (
          <FieldGroup>
            <Field>
              <FieldLabel className="text-xs">Credit Tier</FieldLabel>
              <Select
                items={tierItems}
                value={tier || null}
                onValueChange={(v) => setTier((v as string) ?? "")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {tierItems.map((item) => (
                      <SelectItem key={String(item.value)} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel className="text-xs">Notes</FieldLabel>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional..."
                rows={2}
              />
            </Field>
            <div className="flex gap-2">
              <Button
                size="xs"
                disabled={!tier || isActioning}
                onClick={() => handleAction("approved", parseInt(tier))}
              >
                {isActioning ? "..." : "Confirm"}
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() => setShowApprove(false)}
              >
                Cancel
              </Button>
            </div>
          </FieldGroup>
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            {app.status !== "approved" && (
              <Button size="xs" onClick={() => setShowApprove(true)}>
                Approve
              </Button>
            )}
            {app.status !== "rejected" && (
              <Button
                variant="destructive"
                size="xs"
                disabled={isActioning}
                onClick={() => handleAction("rejected")}
              >
                Reject
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function SidebarSection({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="border-b py-3">
      <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
        {title}
      </span>
      <div className="flex flex-col gap-1">{children}</div>
    </div>
  )
}

function SidebarField({
  label,
  value,
  href,
  bold,
}: {
  label: string
  value: string | null | undefined
  href?: string
  bold?: boolean
}) {
  if (!value) return null
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="max-w-[180px] truncate text-[11px] text-primary hover:underline"
        >
          {value}
        </a>
      ) : (
        <span
          className={`max-w-[180px] truncate text-[11px] ${bold ? "font-semibold" : ""}`}
        >
          {value}
        </span>
      )}
    </div>
  )
}

// ─── Dashboard ──────────────────────────────────────────────────────────

function AdminDashboard() {
  const { applications: initialApps } = Route.useLoaderData()
  const [applications, setApplications] = useState(initialApps)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [selectedId, setSelectedId] = useState<string | null>(
    initialApps[0]?.id ?? null
  )
  const [sidebarOpen, setSidebarOpen] = useState(!!initialApps[0])

  // Integration connection status
  const [npConnected, setNpConnected] = useState<boolean | null>(null)
  const [sfConnected, setSfConnected] = useState<boolean | null>(null)
  const [showNpInput, setShowNpInput] = useState(false)
  const [npCookieInput, setNpCookieInput] = useState("")

  // Check integration connections on mount
  useEffect(() => {
    const npCookie = getNpCookie()
    if (npCookie) {
      checkNinjaPanel({ data: npCookie })
        .then((r) => setNpConnected(r.connected))
        .catch(() => setNpConnected(false))
    } else {
      setNpConnected(false)
    }

    checkSalesforce()
      .then((r) => setSfConnected(r.connected))
      .catch(() => setSfConnected(false))
  }, [])

  const filtered = useMemo(() => {
    const result = applications.filter((app) => {
      const matchesSearch =
        !search ||
        app.companyName.toLowerCase().includes(search.toLowerCase()) ||
        app.contactEmail.toLowerCase().includes(search.toLowerCase()) ||
        app.contactName.toLowerCase().includes(search.toLowerCase())
      const matchesStatus =
        statusFilter === "all" || app.status === statusFilter
      return matchesSearch && matchesStatus
    })
    // Sort by priority score descending (highest priority first)
    return result.sort(
      (a, b) => (b.priorityScore ?? 0) - (a.priorityScore ?? 0)
    )
  }, [applications, search, statusFilter])

  const counts = {
    all: applications.length,
    pending: applications.filter((a) => a.status === "pending").length,
    in_review: applications.filter((a) => a.status === "in_review").length,
    approved: applications.filter((a) => a.status === "approved").length,
    rejected: applications.filter((a) => a.status === "rejected").length,
  }

  const totalRecommended = applications.reduce(
    (s, a) => s + (a.recommendedTier || 0),
    0
  )
  const totalApproved = applications.reduce(
    (s, a) => s + (a.creditTier || 0),
    0
  )
  const totalDistributed = applications.reduce(
    (s, a) => s + (a.creditsAllocated || 0),
    0
  )

  const selectedApp = selectedId
    ? applications.find((a) => a.id === selectedId)
    : null

  const handleAppUpdate = useCallback((updated: Application) => {
    setApplications((prev) =>
      prev.map((a) => (a.id === updated.id ? updated : a))
    )
  }, [])

  return (
    <div className="flex h-svh overflow-hidden bg-secondary/50 p-2">
      <div className="flex flex-1 flex-col overflow-hidden rounded-xl bg-white shadow-xs ring-1 ring-neutral-200/50">
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-neutral-200/50 px-4">
          <div className="flex shrink-0 items-center gap-2">
            <LogosCloudflareIcon />
            <h1 className="flex-1 text-sm font-medium">
              Cloudflare for Startups
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {/* Integration status indicators */}
            <div className="flex items-center gap-2">
              {/* NinjaPanel connection */}
              <div className="relative">
                <button
                  onClick={() => setShowNpInput(!showNpInput)}
                  className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-medium ring-1 ring-inset transition-colors hover:bg-muted/50"
                  style={{
                    color:
                      npConnected === null
                        ? "var(--color-muted-foreground)"
                        : npConnected
                          ? "var(--color-emerald-600, #059669)"
                          : "var(--color-destructive)",
                    borderColor:
                      npConnected === null
                        ? "var(--color-border)"
                        : npConnected
                          ? "var(--color-emerald-600, #059669)"
                          : "var(--color-destructive)",
                  }}
                >
                  <span
                    className={`inline-block size-1.5 rounded-full ${npConnected === null ? "bg-muted-foreground" : npConnected ? "bg-emerald-500" : "bg-destructive"}`}
                  />
                  NP
                </button>
                {showNpInput && (
                  <div className="absolute top-full right-0 z-20 mt-1 flex w-72 flex-col gap-2 rounded-lg border bg-white p-3 shadow-lg">
                    <span className="text-[11px] font-medium">
                      NinjaPanel Session Cookie
                    </span>
                    <Input
                      value={npCookieInput}
                      onChange={(e) => setNpCookieInput(e.target.value)}
                      placeholder="Paste cookie from NinjaPanel..."
                      className="h-7 text-[11px]"
                    />
                    <div className="flex gap-2">
                      <Button
                        size="xs"
                        onClick={async () => {
                          setNpCookie(npCookieInput)
                          setShowNpInput(false)
                          const r = await checkNinjaPanel({
                            data: npCookieInput,
                          })
                          setNpConnected(r.connected)
                        }}
                        disabled={!npCookieInput.trim()}
                      >
                        Connect
                      </Button>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => setShowNpInput(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Salesforce status */}
              <div
                className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-medium ring-1 ring-inset"
                style={{
                  color:
                    sfConnected === null
                      ? "var(--color-muted-foreground)"
                      : sfConnected
                        ? "var(--color-emerald-600, #059669)"
                        : "var(--color-destructive)",
                  borderColor:
                    sfConnected === null
                      ? "var(--color-border)"
                      : sfConnected
                        ? "var(--color-emerald-600, #059669)"
                        : "var(--color-destructive)",
                }}
              >
                <span
                  className={`inline-block size-1.5 rounded-full ${sfConnected === null ? "bg-muted-foreground" : sfConnected ? "bg-emerald-500" : "bg-destructive"}`}
                />
                SF
              </div>
            </div>
            <Input
              placeholder="Search company, email or name"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 max-w-[290px] text-xs"
            />
          </div>
        </header>
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-neutral-200/50 ps-1 pe-4">
          <Tabs value={statusFilter} onValueChange={setStatusFilter}>
            <TabsList>
              <TabsTrigger value="all">All {counts.all}</TabsTrigger>
              <TabsTrigger value="pending">
                Pending {counts.pending}
              </TabsTrigger>
              <TabsTrigger value="in_review">
                Review {counts.in_review}
              </TabsTrigger>
              <TabsTrigger value="approved">
                Approved {counts.approved}
              </TabsTrigger>
              <TabsTrigger value="rejected">
                Rejected {counts.rejected}
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="flex items-center gap-4">
            <Stat
              label="Recommended"
              value={`$${(totalRecommended / 1000).toFixed(0)}k`}
            />
            <Stat
              label="Approved Credits"
              value={`$${(totalApproved / 1000).toFixed(0)}k`}
            />
            <Stat
              label="Distributed"
              value={`$${(totalDistributed / 1000).toFixed(0)}k`}
            />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-background">
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-5 py-2 font-medium">Company</th>
                <th className="px-3 py-2 font-medium">Contact</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Verification</th>
                <th className="px-3 py-2 font-medium">Tier</th>
                <th className="px-3 py-2 font-medium">Score</th>
                <th className="px-3 py-2 font-medium">Date</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((app) => {
                const st = STATUS_CONFIG[app.status] ?? STATUS_CONFIG.pending
                const isSelected = app.id === selectedId
                const favicon = getFaviconUrl(app.website)
                return (
                  <tr
                    key={app.id}
                    onClick={() => {
                      if (isSelected) {
                        setSelectedId(null)
                        setSidebarOpen(false)
                      } else {
                        setSelectedId(app.id)
                        setSidebarOpen(true)
                      }
                    }}
                    className={`cursor-pointer border-b transition-colors ${
                      isSelected ? "bg-muted/50" : "hover:bg-muted/30"
                    }`}
                  >
                    <td className="px-5 py-2.5">
                      <div className="flex items-center gap-2.5">
                        {favicon && (
                          <img
                            src={favicon}
                            alt=""
                            className="size-7 rounded"
                          />
                        )}
                        <div className="flex flex-col">
                          <span className="text-xs font-medium">
                            {app.companyName}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {(() => {
                              try {
                                return new URL(app.website).hostname.replace(
                                  /^www\./,
                                  ""
                                )
                              } catch {
                                return app.website
                              }
                            })()}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        {app.linkedinAvatarUrl ? (
                          <Avatar size="sm">
                            <AvatarImage
                              src={app.linkedinAvatarUrl}
                              alt={app.contactName}
                            />
                            <AvatarFallback>
                              {app.contactName.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                        ) : (
                          <Avatar size="sm">
                            <AvatarFallback>
                              {app.contactName.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                        )}
                        <div className="flex flex-col">
                          <span className="text-xs">{app.contactName}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {app.contactEmail}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant={st.variant}>{st.label}</Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`flex items-center gap-1 text-xs ${
                          app.verificationStatus === "completed"
                            ? "text-emerald-600"
                            : app.verificationStatus === "failed"
                              ? "text-destructive"
                              : "text-muted-foreground"
                        }`}
                      >
                        {app.verificationStatus === "completed" && (
                          <Check className="size-3.5" />
                        )}
                        {app.verificationStatus === "completed"
                          ? "Done"
                          : app.verificationStatus === "running"
                            ? "Running"
                            : app.verificationStatus === "failed"
                              ? "Failed"
                              : "Pending"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-xs font-medium">
                      {app.recommendedTier
                        ? `$${(app.recommendedTier / 1000).toFixed(0)}k`
                        : "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      {app.aiScore != null ? (
                        <ScoreCircle score={app.aiScore} />
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">
                      {formatDate(app.createdAt)}
                    </td>
                  </tr>
                )
              })}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-12 text-center text-sm text-muted-foreground"
                  >
                    No applications found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div
        className={`h-full shrink-0 overflow-hidden transition-[width] duration-300 ease-in-out ${
          sidebarOpen && selectedApp ? "w-96" : "w-0"
        }`}
      >
        <div
          className={`h-full w-96 transition-transform duration-300 ease-in-out ${
            sidebarOpen && selectedApp ? "translate-x-0" : "translate-x-full"
          }`}
        >
          {/* Sidebar panel */}
          {selectedApp && (
            <div className="h-full">
              <SidebarPanel
                key={selectedApp.id}
                app={selectedApp}
                onClose={() => setSidebarOpen(false)}
                onUpdate={handleAppUpdate}
                allApplications={applications}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-semibold">{value}</span>
    </div>
  )
}
