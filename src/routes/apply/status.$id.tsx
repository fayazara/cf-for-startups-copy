import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useState, useMemo, useRef, useCallback } from "react"
import { getApplicationStatus, resetVerification } from "@/server/applications"
import { runVerification } from "@/server/verify"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { TextShimmer } from "@/components/ui/text-shimmer"

interface PublicApplication {
  id: string
  companyName: string
  website: string
  verificationStatus: "pending" | "running" | "completed" | "failed"
  verificationResult: string | null
  status: string
  createdAt: string
}

export const Route = createFileRoute("/apply/status/$id")({
  loader: async ({ params }) => {
    const application = await getApplicationStatus({ data: params.id })
    return { application }
  },
  component: StatusPage,
})

// ─── Verification checks mapped to friendly status messages ─────────────

const CHECK_MESSAGES: { id: string; label: string }[] = [
  { id: "foundingDate", label: "Checking when you were founded" },
  { id: "fundingStage", label: "Checking funding stage eligibility" },
  { id: "website", label: "Visiting your website" },
  { id: "duplicate", label: "Checking for existing applications" },
  { id: "linkedin", label: "Reviewing your LinkedIn" },
  { id: "cloudflare_account", label: "Verifying Cloudflare account" },
  { id: "businessEmail", label: "Verifying your business email" },
  { id: "funding", label: "Looking into your funding" },
  { id: "enterprise", label: "Checking account type" },
  { id: "badDebt", label: "Verifying account standing" },
  { id: "github", label: "Reviewing your GitHub activity" },
  { id: "socialMedia", label: "Checking social media presence" },
]

// ─── Confetti ───────────────────────────────────────────────────────────

function Confetti({
  originRef,
}: {
  originRef: React.RefObject<HTMLDivElement | null>
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const origin = originRef.current
    if (!canvas || !origin) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    // Size canvas to viewport
    canvas.width = window.innerWidth
    canvas.height = window.innerHeight

    // Get origin position (center of the green check)
    const rect = origin.getBoundingClientRect()
    const ox = rect.left + rect.width / 2
    const oy = rect.top + rect.height / 2

    const colors = [
      "rgba(34, 197, 94, 0.7)", // green
      "rgba(34, 197, 94, 0.4)", // green light
      "rgba(163, 230, 53, 0.6)", // lime
      "rgba(96, 165, 250, 0.5)", // blue
      "rgba(251, 191, 36, 0.5)", // amber
      "rgba(167, 139, 250, 0.4)", // violet
      "rgba(34, 197, 94, 0.3)", // green very light
    ]

    interface Particle {
      x: number
      y: number
      vx: number
      vy: number
      size: number
      color: string
      life: number
      maxLife: number
      rotation: number
      rotationSpeed: number
      shape: "rect" | "circle"
    }

    const particles: Particle[] = []
    const count = 60

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = 2 + Math.random() * 5
      particles.push({
        x: ox,
        y: oy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2, // bias upward
        size: 3 + Math.random() * 5,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 0,
        maxLife: 60 + Math.random() * 40,
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 10,
        shape: Math.random() > 0.5 ? "rect" : "circle",
      })
    }

    let frame: number
    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      let alive = false

      for (const p of particles) {
        p.life++
        if (p.life > p.maxLife) continue
        alive = true

        p.x += p.vx
        p.y += p.vy
        p.vy += 0.12 // gravity
        p.vx *= 0.99
        p.rotation += p.rotationSpeed

        const progress = p.life / p.maxLife
        const alpha =
          progress < 0.2 ? progress / 0.2 : 1 - (progress - 0.2) / 0.8

        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate((p.rotation * Math.PI) / 180)
        ctx.globalAlpha = Math.max(0, alpha)
        ctx.fillStyle = p.color

        if (p.shape === "rect") {
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
        } else {
          ctx.beginPath()
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2)
          ctx.fill()
        }

        ctx.restore()
      }

      if (alive) {
        frame = requestAnimationFrame(animate)
      }
    }

    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [originRef])

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-50"
      style={{ width: "100vw", height: "100vh" }}
    />
  )
}

// ─── Animated green check ───────────────────────────────────────────────

function AnimatedCheck({
  checkRef,
}: {
  checkRef: React.RefObject<HTMLDivElement | null>
}) {
  return (
    <div
      ref={checkRef}
      className="flex size-12 items-center justify-center rounded-full bg-emerald-500/10"
      style={{ animation: "fade-in-up 0.5s ease-out both" }}
    >
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        className="text-emerald-500"
      >
        <path
          d="M5 12L10 17L19 7"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-[draw-check_0.4s_ease-out_0.2s_both]"
          style={{
            strokeDasharray: 24,
            strokeDashoffset: 24,
          }}
        />
      </svg>
    </div>
  )
}

// ─── Animated status line ───────────────────────────────────────────────

function StatusLine({
  text,
  state,
  index,
}: {
  text: string
  state: "done" | "active" | "pending"
  index: number
}) {
  if (state === "pending") return null

  return (
    <div
      className="flex items-center gap-3 py-1"
      style={{
        animation: "fade-in-up 0.4s ease-out both",
        animationDelay: `${index * 60}ms`,
      }}
    >
      {state === "done" ? (
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          className="shrink-0 text-emerald-500/60"
        >
          <path
            d="M3.5 8L6.5 11L12.5 4.5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <div className="flex size-4 shrink-0 items-center justify-center">
          <div className="size-1.5 animate-pulse rounded-full bg-foreground/40" />
        </div>
      )}
      {state === "active" ? (
        <TextShimmer duration={2} spread={30} className="text-sm">
          {text}
        </TextShimmer>
      ) : (
        <span className="text-sm text-muted-foreground/50">{text}</span>
      )}
    </div>
  )
}

// ─── Status page ────────────────────────────────────────────────────────

function StatusPage() {
  const loaderData = Route.useLoaderData()
  const [application, setApplication] = useState<PublicApplication>(
    loaderData.application as PublicApplication
  )
  const [showCelebration, setShowCelebration] = useState(false)
  const celebrationTriggered = useRef(false)
  const checkRef = useRef<HTMLDivElement>(null)

  // Auto-trigger verification if pending, and poll for updates while running
  useEffect(() => {
    if (application.verificationStatus === "pending") {
      setApplication((prev) => ({
        ...prev,
        verificationStatus: "running" as const,
      }))
      runVerification({ data: application.id })
        .then(async () => {
          const updated = (await getApplicationStatus({
            data: application.id,
          })) as PublicApplication
          setApplication(updated)
        })
        .catch(() => {
          // Will be picked up by polling
        })
    }

    if (
      application.verificationStatus !== "running" &&
      application.verificationStatus !== "pending"
    ) {
      return
    }

    const interval = setInterval(async () => {
      try {
        const updated = (await getApplicationStatus({
          data: application.id,
        })) as PublicApplication
        setApplication(updated)
        if (
          updated.verificationStatus !== "running" &&
          updated.verificationStatus !== "pending"
        ) {
          clearInterval(interval)
        }
      } catch {
        // Ignore polling errors
      }
    }, 2000)

    return () => clearInterval(interval)
  }, [application.id, application.verificationStatus])

  const parsedResult = useMemo(() => {
    if (!application.verificationResult) return null
    try {
      const raw =
        typeof application.verificationResult === "string"
          ? JSON.parse(application.verificationResult)
          : application.verificationResult
      return raw as Record<string, { status: string; message: string }>
    } catch {
      return null
    }
  }, [application.verificationResult])

  const isVerifying =
    application.verificationStatus === "running" ||
    application.verificationStatus === "pending"

  const isComplete =
    application.verificationStatus === "completed" ||
    application.verificationStatus === "failed"

  // Trigger celebration when verification completes successfully
  useEffect(() => {
    if (
      isComplete &&
      application.verificationStatus === "completed" &&
      !celebrationTriggered.current
    ) {
      celebrationTriggered.current = true

      // Small delay so the check lines finish rendering first
      const timer = setTimeout(() => {
        setShowCelebration(true)
      }, 600)

      return () => clearTimeout(timer)
    }
  }, [isComplete, application.verificationStatus])

  // Determine state of each check
  const completedKeys = parsedResult ? Object.keys(parsedResult) : []

  const handleRetry = useCallback(async () => {
    celebrationTriggered.current = false
    setShowCelebration(false)
    await resetVerification({ data: application.id })
    setApplication((prev) => ({
      ...prev,
      verificationStatus: "running" as const,
      verificationResult: null,
    }))
    await runVerification({ data: application.id })
    const updated = (await getApplicationStatus({
      data: application.id,
    })) as PublicApplication
    setApplication(updated)
  }, [application.id])

  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-secondary/50 px-6 py-10">
      {/* Confetti layer */}
      {showCelebration && <Confetti originRef={checkRef} />}

      <div className="flex w-full max-w-md flex-col items-center gap-8">
        {/* Main card */}
        <Card className="w-full">
          <CardContent className="flex flex-col gap-5">
            {/* Header area */}
            <div className="flex items-center justify-between bg-neutral-100 p-4 rounded-xl ring-1 ring-neutral-200">
              <h2 className="flex items-center gap-2 text-base font-medium">
                <div className="flex size-8 items-center justify-center rounded-md bg-white ring-1 ring-gray-200">
                  <img
                    src={`https://www.google.com/s2/favicons?domain=${application.website}&sz=256`}
                    alt={application.companyName}
                    className="size-5 rounded"
                  />
                </div>
                {application.companyName}
              </h2>
              <p className="text-xs text-muted-foreground">
                {isVerifying
                  ? "We're reviewing your application"
                  : isComplete && application.verificationStatus === "completed"
                    ? "Verification complete"
                    : "Verification encountered an issue"}
              </p>
            </div>

            {/* Animated status lines */}
            <div className="flex flex-col">
              {/* Initial "waking up" message */}
              {isVerifying && completedKeys.length === 0 && (
                <div
                  className="flex items-center gap-3 py-1"
                  style={{ animation: "fade-in-up 0.4s ease-out both" }}
                >
                  <div className="flex size-4 shrink-0 items-center justify-center">
                    <div className="size-1.5 animate-pulse rounded-full bg-foreground/40" />
                  </div>
                  <TextShimmer duration={2} spread={30} className="text-sm">
                    Waking up
                  </TextShimmer>
                </div>
              )}

              {CHECK_MESSAGES.map((check, i) => {
                const result = parsedResult?.[check.id]
                let state: "done" | "active" | "pending"

                if (result) {
                  state = "done"
                } else if (isComplete) {
                  state = "done"
                } else if (isVerifying) {
                  const isNext =
                    completedKeys.length === i ||
                    (completedKeys.length === 0 && i === 0)
                  state = isNext ? "active" : "pending"
                } else {
                  state = "pending"
                }

                return (
                  <StatusLine
                    key={check.id}
                    text={check.label}
                    state={state}
                    index={i}
                  />
                )
              })}

              {/* Completion message */}
              {isComplete && application.verificationStatus === "completed" && (
                <div
                  className="mt-6 flex flex-col items-center gap-4 border-t border-border pt-6"
                  style={{
                    animation: "fade-in-up 0.5s ease-out both",
                    animationDelay: "300ms",
                  }}
                >
                  <AnimatedCheck checkRef={checkRef} />

                  <div className="flex flex-col items-center gap-1 text-center">
                    <p className="text-sm font-medium">Application received</p>
                    <p className="text-xs text-muted-foreground">
                      Our team will review your application and get back to you
                      shortly.
                    </p>
                  </div>
                </div>
              )}

              {/* Failure message */}
              {isComplete && application.verificationStatus === "failed" && (
                <div
                  className="mt-4 flex flex-col gap-2 border-t border-border pt-4"
                  style={{
                    animation: "fade-in-up 0.5s ease-out both",
                    animationDelay: "200ms",
                  }}
                >
                  <p className="text-center text-sm text-muted-foreground">
                    Verification encountered an issue. Please try again or
                    contact us for help.
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Retry only on failure */}
        {application.verificationStatus === "failed" && (
          <Button variant="outline" size="sm" onClick={handleRetry}>
            Retry verification
          </Button>
        )}
      </div>
    </main>
  )
}
