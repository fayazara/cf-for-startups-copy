export function scoreColor(score: number) {
  if (score >= 70) return "text-emerald-600"
  if (score >= 50) return "text-amber-600"
  return "text-destructive"
}

export function scoreStroke(score: number) {
  if (score >= 70) return "#059669"
  if (score >= 50) return "#d97706"
  return "var(--destructive)"
}

export function ScoreCircle({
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
