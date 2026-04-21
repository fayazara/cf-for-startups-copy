import { createFileRoute } from "@tanstack/react-router"
import { useState, useCallback, useMemo, type SVGProps } from "react"
import {
  CircleCheck,
  CircleX,
  CircleAlert,
  TriangleAlert,
  Info,
  ShieldAlert,
  Check,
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

import type { Application } from "@/db/schema"

export const Route = createFileRoute("/admin/")({
  loader: async () => {
    const applications = await listApplications()
    return { applications: applications as Application[] }
  },
  component: AdminDashboard,
})

// ─── Configs ────────────────────────────────────────────────────────────

const statusConfig: Record<
  string,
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

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

function scoreColor(score: number) {
  if (score >= 70) return "text-emerald-600"
  if (score >= 50) return "text-amber-600"
  return "text-destructive"
}

function scoreStroke(score: number) {
  if (score >= 70) return "#059669"
  if (score >= 50) return "#d97706"
  return "var(--destructive)"
}

function ScoreCircle({
  score,
  size = 32,
  showLabel = true,
}: {
  score: number
  size?: number
  showLabel?: boolean
}) {
  const r = (size - 4) / 2
  const circ = 2 * Math.PI * r
  const offset = circ - (score / 100) * circ
  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={3.5}
          className="text-muted-foreground/30"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={scoreStroke(score)}
          strokeWidth={3.5}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      {showLabel && (
        <span
          className={`absolute text-[9px] leading-none font-semibold ${scoreColor(score)}`}
        >
          {score}
        </span>
      )}
    </div>
  )
}

function getFaviconUrl(website: string) {
  try {
    const domain = new URL(website).hostname
    return `https://www.google.com/s2/favicons?domain=${domain}&sz=256`
  } catch {
    return null
  }
}

// ─── Check icon ─────────────────────────────────────────────────────────

function CheckIcon({ status }: { status: string }) {
  switch (status) {
    case "pass":
      return <CircleCheck className="size-4 shrink-0 text-emerald-600" />
    case "fail":
      return <CircleX className="size-4 shrink-0 text-destructive" />
    case "warn":
      return <CircleAlert className="size-4 shrink-0 text-amber-600" />
    default:
      return (
        <div className="size-4 shrink-0 rounded-full border border-muted" />
      )
  }
}

function Sources({ sources }: { sources?: { url: string; title: string }[] }) {
  if (!sources || sources.length === 0) return null
  const seen = new Set<string>()
  const unique = sources.filter((s) => {
    const clean = s.title.replace(/^www\./, "")
    if (seen.has(clean)) return false
    seen.add(clean)
    return true
  })
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {unique.map((source) => (
        <a
          key={source.url}
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 rounded-full bg-muted px-1 py-0.5 text-[10px] text-muted-foreground ring-1 ring-muted-foreground/20 hover:text-foreground"
        >
          <img
            src={`https://www.google.com/s2/favicons?domain=${source.title}&sz=16`}
            alt=""
            className="size-3 rounded-sm"
          />
          {source.title.replace(/^www\./, "")}
        </a>
      ))}
    </div>
  )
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

  const status = statusConfig[app.status] ?? statusConfig.pending

  const parsedResult = app.verificationResult
    ? (() => {
        try {
          return JSON.parse(app.verificationResult as string) as Record<
            string,
            {
              status: string
              message: string
              sources?: { url: string; title: string }[]
            }
          >
        } catch {
          return null
        }
      })()
    : null

  const checkLabels: Record<string, string> = {
    foundingDate: "Founding Date",
    fundingStage: "Funding Stage",
    website: "Website",
    duplicate: "Duplicate",
    linkedin: "LinkedIn",
    cloudflare_account: "Cloudflare Account",
    businessEmail: "Business Email",
    funding: "Funding",
    enterprise: "Enterprise",
    badDebt: "Account",
    github: "GitHub",
    socialMedia: "Social Media",
    creditTier: "Credit Tier",
  }

  const tierItems = [
    { label: "Select tier", value: null },
    { label: "$10,000 — Bootstrapped", value: "10000" },
    { label: "$100,000 — Pre-seed / Seed", value: "100000" },
    { label: "$350,000 — Series A / B", value: "350000" },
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
            const flags = app.aiRiskFlags
              ? (() => {
                  try {
                    return JSON.parse(app.aiRiskFlags as string) as {
                      severity: string
                      flag: string
                      detail: string
                    }[]
                  } catch {
                    return []
                  }
                })()
              : []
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
                  const st = statusConfig[other.status] ?? statusConfig.pending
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
                    <CheckIcon status={check.status} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium">
                          {checkLabels[key] || key}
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
            {app.status !== "needs_info" && (
              <Button
                variant="outline"
                size="xs"
                disabled={isActioning}
                onClick={() => handleAction("needs_info")}
              >
                Request Info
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
    needs_info: applications.filter((a) => a.status === "needs_info").length,
  }

  const totalRecommended = applications.reduce(
    (s, a) => s + (a.recommendedTier || 0),
    0
  )
  const totalApproved = applications.reduce(
    (s, a) => s + (a.creditTier || 0),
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

  function LogosCloudflareIcon(props: SVGProps<SVGSVGElement>) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="2.19em"
        height="1em"
        viewBox="0 0 256 117"
        {...props}
      >
        {/* Icon from SVG Logos by Gil Barbara - https://raw.githubusercontent.com/gilbarbara/logos/master/LICENSE.txt */}
        <path
          fill="#fbad41"
          d="M205.52 50.813c-.858 0-1.705.03-2.551.058q-.207.012-.398.094a1.42 1.42 0 0 0-.92.994l-3.628 12.672c-1.565 5.449-.983 10.48 1.646 14.174c2.41 3.416 6.42 5.421 11.289 5.655l19.679 1.194c.585.03 1.092.312 1.4.776a1.92 1.92 0 0 1 .2 1.692a2.5 2.5 0 0 1-2.134 1.662l-20.448 1.193c-11.11.515-23.062 9.58-27.255 20.633l-1.474 3.9a1.092 1.092 0 0 0 .967 1.49h70.425a1.87 1.87 0 0 0 1.81-1.365A51.2 51.2 0 0 0 256 101.828c0-28.16-22.582-50.984-50.449-50.984"
        />
        <path
          fill="#f6821f"
          d="m174.782 115.362l1.303-4.583c1.568-5.449.987-10.48-1.639-14.173c-2.418-3.417-6.424-5.422-11.296-5.656l-92.312-1.193a1.82 1.82 0 0 1-1.459-.776a1.92 1.92 0 0 1-.203-1.693a2.5 2.5 0 0 1 2.154-1.662l93.173-1.193c11.063-.511 23.015-9.58 27.208-20.633l5.313-14.04c.214-.596.27-1.238.156-1.86C191.126 20.51 166.91 0 137.96 0C111.269 0 88.626 17.403 80.5 41.596a27 27 0 0 0-19.156-5.359C48.549 37.524 38.25 47.946 36.979 60.88a27.9 27.9 0 0 0 .702 9.642C16.773 71.145 0 88.454 0 109.726c0 1.923.137 3.818.413 5.667c.115.897.879 1.57 1.783 1.568h170.48a2.22 2.22 0 0 0 2.106-1.63"
        />
      </svg>
    )
  }

  return (
    <div className="flex h-svh overflow-hidden bg-secondary/50 p-2 pe-0">
      <div className="flex flex-1 flex-col overflow-hidden rounded-xl bg-white shadow-xs ring-1 ring-neutral-200/50">
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-neutral-200/50 px-4">
          <div className="flex shrink-0 items-center gap-2">
            <LogosCloudflareIcon />
            <h1 className="flex-1 text-sm font-medium">
              Cloudflare for Startups
            </h1>
          </div>
          <Input
            placeholder="Search company, email or name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 max-w-[290px] text-xs"
          />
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
              <TabsTrigger value="needs_info">
                Info {counts.needs_info}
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
                const st = statusConfig[app.status] ?? statusConfig.pending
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
