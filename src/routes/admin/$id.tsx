import { createFileRoute, Link } from "@tanstack/react-router"
import { useState } from "react"
import {
  getApplication,
  updateApplicationStatus,
  resetVerification,
} from "@/server/applications"
import { runVerification } from "@/server/verify"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import type { Application } from "@/db/schema"

export const Route = createFileRoute("/admin/$id")({
  loader: async ({ params }) => {
    const application = (await getApplication({
      data: params.id,
    })) as Application
    return { application }
  },
  component: ApplicationDetail,
})

// ─── Status configs ─────────────────────────────────────────────────────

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

// ─── Check icon ─────────────────────────────────────────────────────────

function CheckIcon({
  status,
}: {
  status: "pass" | "fail" | "warn" | "skip" | "error" | "pending"
}) {
  switch (status) {
    case "pass":
      return (
        <div className="flex size-5 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path
              d="M2.5 6L5 8.5L9.5 3.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )
    case "fail":
      return (
        <div className="flex size-5 items-center justify-center rounded-full bg-destructive/15 text-destructive">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path
              d="M3 3L9 9M9 3L3 9"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      )
    case "warn":
      return (
        <div className="flex size-5 items-center justify-center rounded-full bg-amber-500/15 text-amber-600">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path
              d="M6 3.5V6.5M6 8.5V8"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      )
    default:
      return <div className="size-5 rounded-full border-2 border-muted" />
  }
}

// ─── Sources ────────────────────────────────────────────────────────────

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
          className="flex items-center gap-1 rounded-full bg-muted/50 px-2 py-0.5 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground"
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

// ─── Info row ───────────────────────────────────────────────────────────

function InfoRow({
  label,
  value,
  href,
}: {
  label: string
  value: string | number | null | undefined
  href?: string
}) {
  if (!value) return null
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <span className="text-sm text-muted-foreground">{label}</span>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {value}
        </a>
      ) : (
        <span className="text-sm font-medium">{String(value)}</span>
      )}
    </div>
  )
}

// ─── Detail Page ────────────────────────────────────────────────────────

function ApplicationDetail() {
  const { application: initialApp } = Route.useLoaderData()
  const [app, setApp] = useState(initialApp)
  const [isActioning, setIsActioning] = useState(false)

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
              details?: Record<string, unknown>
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

  async function handleAction(
    newStatus: "approved" | "rejected" | "needs_info" | "in_review",
    creditTier?: number,
    notes?: string
  ) {
    setIsActioning(true)
    try {
      await updateApplicationStatus({
        data: {
          id: app.id,
          status: newStatus,
          creditTier,
          notes,
        },
      })
      const updated = (await getApplication({ data: app.id })) as Application
      setApp(updated)
    } finally {
      setIsActioning(false)
    }
  }

  async function handleRetryVerification() {
    await resetVerification({ data: app.id })
    setApp((prev) => ({
      ...prev,
      verificationStatus: "running" as const,
      verificationResult: null,
      verificationSummary: null,
    }))
    await runVerification({ data: app.id })
    const updated = (await getApplication({ data: app.id })) as Application
    setApp(updated)
  }

  return (
    <div className="flex min-h-svh flex-col">
      {/* Header */}
      <header className="flex items-center justify-between border-b px-6 py-4">
        <div className="flex items-center gap-3">
          <Link
            to="/admin"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            &larr; Back
          </Link>
          <Separator orientation="vertical" className="h-5" />
          <h1 className="text-lg font-semibold">{app.companyName}</h1>
          <Badge variant={status.variant}>{status.label}</Badge>
        </div>
        <div className="flex items-center gap-2">
          {/* Quick actions */}
          {app.status !== "approved" && (
            <ApproveSheet
              app={app}
              onApprove={handleAction}
              isLoading={isActioning}
            />
          )}
          {app.status !== "rejected" && (
            <Button
              variant="outline"
              size="sm"
              disabled={isActioning}
              onClick={() => handleAction("rejected")}
            >
              Reject
            </Button>
          )}
          {app.status !== "needs_info" && (
            <Button
              variant="outline"
              size="sm"
              disabled={isActioning}
              onClick={() => handleAction("needs_info")}
            >
              Request Info
            </Button>
          )}
        </div>
      </header>

      <div className="flex flex-1 gap-6 p-6">
        {/* Left column — Application details */}
        <div className="flex flex-1 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Company</CardTitle>
            </CardHeader>
            <CardContent>
              <InfoRow label="Name" value={app.companyName} />
              <InfoRow label="Website" value={app.website} href={app.website} />
              <InfoRow label="Founded" value={app.foundedYear} />
              <InfoRow
                label="Location"
                value={
                  [app.city, app.country].filter(Boolean).join(", ") || null
                }
              />
              <InfoRow label="Address" value={app.address} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Contact</CardTitle>
            </CardHeader>
            <CardContent>
              <InfoRow label="Name" value={app.contactName} />
              <InfoRow label="Email" value={app.contactEmail} />
              <InfoRow label="CF Account" value={app.accountEmail} />
              <InfoRow
                label="LinkedIn"
                value={app.linkedinUrl ? "View Profile" : null}
                href={app.linkedinUrl ?? undefined}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Funding</CardTitle>
            </CardHeader>
            <CardContent>
              <InfoRow label="Source" value={app.fundingSource} />
              <InfoRow label="Amount" value={app.fundingAmount} />
              <InfoRow label="Investors" value={app.investors} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Accelerator</CardTitle>
            </CardHeader>
            <CardContent>
              <InfoRow
                label="Program"
                value={app.acceleratorId || app.acceleratorOther}
              />
              <InfoRow label="Batch" value={app.acceleratorBatch} />
              <InfoRow label="Referred By" value={app.referredBy} />
              <InfoRow label="Promo Code" value={app.promoCode} />
            </CardContent>
          </Card>

          {app.notes && (
            <Card>
              <CardHeader>
                <CardTitle>Notes</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{app.notes}</p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right column — Verification + Credits */}
        <div className="flex w-[400px] flex-col gap-6">
          {/* Credits summary */}
          <Card>
            <CardHeader>
              <CardTitle>Credits</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">
                  Recommended
                </span>
                <span className="text-lg font-semibold">
                  {app.recommendedTier
                    ? `$${app.recommendedTier.toLocaleString()}`
                    : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Approved</span>
                <span className="text-lg font-semibold text-primary">
                  {app.creditTier ? `$${app.creditTier.toLocaleString()}` : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Allocated</span>
                <span className="text-lg font-semibold">
                  {app.creditsAllocated > 0
                    ? `$${app.creditsAllocated.toLocaleString()}`
                    : "—"}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Verification report */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Verification</CardTitle>
                <div className="flex items-center gap-2">
                  {app.verificationStatus === "completed" && (
                    <Badge variant="default">Complete</Badge>
                  )}
                  {app.verificationStatus === "failed" && (
                    <Badge variant="destructive">Failed</Badge>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRetryVerification}
                  >
                    Re-run
                  </Button>
                </div>
              </div>
              {app.verificationSummary && (
                <CardDescription>{app.verificationSummary}</CardDescription>
              )}
            </CardHeader>
            <CardContent>
              {parsedResult ? (
                <div className="flex flex-col gap-1">
                  {Object.entries(parsedResult).map(([key, check]) => (
                    <div
                      key={key}
                      className="flex items-start gap-3 rounded-lg px-2 py-2"
                    >
                      <div className="mt-0.5">
                        <CheckIcon
                          status={
                            check.status as
                              | "pass"
                              | "fail"
                              | "warn"
                              | "skip"
                              | "error"
                          }
                        />
                      </div>
                      <div className="flex flex-1 flex-col gap-0.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium">
                            {checkLabels[key] || key}
                          </span>
                          <span
                            className={`text-[10px] ${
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
                              ? "Passed"
                              : check.status === "fail"
                                ? "Failed"
                                : check.status === "warn"
                                  ? "Review"
                                  : check.status}
                          </span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-muted-foreground">
                          {check.message}
                        </p>
                        <Sources sources={check.sources} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {app.verificationStatus === "running"
                    ? "Verification in progress..."
                    : "No verification results yet."}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Metadata */}
          <Card>
            <CardHeader>
              <CardTitle>Metadata</CardTitle>
            </CardHeader>
            <CardContent>
              <InfoRow label="ID" value={app.id} />
              <InfoRow label="Created" value={app.createdAt} />
              <InfoRow label="Updated" value={app.updatedAt} />
              <InfoRow label="Verified" value={app.verifiedAt} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

// ─── Approve Sheet ──────────────────────────────────────────────────────

function ApproveSheet({
  app,
  onApprove,
  isLoading,
}: {
  app: Application
  onApprove: (status: "approved", creditTier?: number, notes?: string) => void
  isLoading: boolean
}) {
  const tierItems = [
    { label: "Select tier", value: null },
    { label: "$10,000 — Bootstrapped", value: "10000" },
    { label: "$100,000 — Pre-seed / Seed", value: "100000" },
    { label: "$350,000 — Series A / B", value: "350000" },
  ]

  const [tier, setTier] = useState<string>(
    app.recommendedTier ? String(app.recommendedTier) : ""
  )
  const [notes, setNotes] = useState("")

  return (
    <Sheet>
      <SheetTrigger render={<Button size="sm" disabled={isLoading} />}>
        Approve
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Approve {app.companyName}</SheetTitle>
          <SheetDescription>
            Set the credit tier and approve this application.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 p-6">
          <FieldGroup>
            <Field>
              <FieldLabel>Credit Tier</FieldLabel>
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
              {app.recommendedTier && (
                <p className="text-xs text-muted-foreground">
                  Agent recommended: ${app.recommendedTier.toLocaleString()}
                </p>
              )}
            </Field>

            <Field>
              <FieldLabel>Notes (optional)</FieldLabel>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Internal notes about this approval..."
                rows={3}
              />
            </Field>
          </FieldGroup>

          <Button
            disabled={!tier || isLoading}
            onClick={() =>
              onApprove("approved", parseInt(tier), notes || undefined)
            }
          >
            {isLoading ? "Approving..." : "Approve Application"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
