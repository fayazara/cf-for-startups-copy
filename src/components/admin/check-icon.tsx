import {
  CircleCheck,
  CircleX,
  CircleAlert,
} from "lucide-react"
import type { CheckStatus } from "@/lib/verification"

// ─── Detailed variant (used in the app detail page) ─────────────────────────

export function CheckIconDetailed({
  status,
}: {
  status: CheckStatus | "pending"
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

// ─── Compact variant (used in the dashboard table/sidebar) ──────────────────

export function CheckIconCompact({ status }: { status: string }) {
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
