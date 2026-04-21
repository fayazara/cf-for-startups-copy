import type { GitHubData } from "@/server/github"

// ─── Color scale (GitHub-style) ────────────────────────────────────────────

function getColor(count: number): string {
  if (count === 0) return "var(--color-muted)"
  if (count <= 2) return "#9be9a8"
  if (count <= 5) return "#40c463"
  if (count <= 10) return "#30a14e"
  return "#216e39"
}

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

// ─── Heatmap ───────────────────────────────────────────────────────────────

function GitHubHeatmap({ data }: { data: GitHubData }) {
  const weeks = data.contributions.weeks
  if (!weeks.length) return null

  const cellSize = 8
  const cellGap = 2
  const step = cellSize + cellGap
  const width = weeks.length * step
  const height = 7 * step

  // Build month labels: find the first occurrence of each month
  const monthPositions: { label: string; x: number }[] = []
  let lastMonth = -1
  weeks.forEach((week, wi) => {
    if (week.length === 0) return
    const d = new Date(week[0].date)
    const m = d.getMonth()
    if (m !== lastMonth) {
      monthPositions.push({ label: MONTH_LABELS[m], x: wi * step })
      lastMonth = m
    }
  })

  return (
    <svg
      width={width}
      height={height + 14}
      viewBox={`0 0 ${width} ${height + 14}`}
      className="w-full"
    >
      {/* Month labels */}
      {monthPositions.map((m) => (
        <text
          key={m.label + m.x}
          x={m.x}
          y={10}
          className="fill-muted-foreground"
          fontSize={8}
          fontFamily="inherit"
        >
          {m.label}
        </text>
      ))}
      {/* Cells */}
      {weeks.map((week, wi) =>
        week.map((day) => (
          <rect
            key={day.date}
            x={wi * step}
            y={week.indexOf(day) * step + 14}
            width={cellSize}
            height={cellSize}
            rx={1.5}
            fill={getColor(day.count)}
            opacity={day.count === 0 ? 0.4 : 1}
          >
            <title>{`${day.date}: ${day.count} contribution${day.count !== 1 ? "s" : ""}`}</title>
          </rect>
        ))
      )}
    </svg>
  )
}

// ─── Full GitHub section ───────────────────────────────────────────────────

export function GitHubSection({ data }: { data: GitHubData }) {
  const { profile, topRepos, contributions } = data
  const accountAge = Math.floor(
    (Date.now() - new Date(profile.createdAt).getTime()) /
      (365.25 * 24 * 60 * 60 * 1000)
  )

  return (
    <div className="flex flex-col gap-3">
      {/* Profile summary */}
      <div className="flex items-center gap-2.5">
        <img
          src={profile.avatarUrl}
          alt={profile.login}
          className="size-8 rounded-full"
        />
        <div className="min-w-0 flex-1">
          <a
            href={`https://github.com/${profile.login}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-medium text-primary hover:underline"
          >
            @{profile.login}
          </a>
          {profile.name && (
            <p className="truncate text-xs text-muted-foreground">
              {profile.name}
            </p>
          )}
        </div>
      </div>

      {/* Stats row */}
      <div className="flex gap-3 text-xs">
        <span className="text-muted-foreground">
          <span className="font-semibold text-foreground">
            {profile.publicRepos}
          </span>{" "}
          repos
        </span>
        <span className="text-muted-foreground">
          <span className="font-semibold text-foreground">
            {profile.followers}
          </span>{" "}
          followers
        </span>
        <span className="text-muted-foreground">
          <span className="font-semibold text-foreground">{accountAge}y</span>{" "}
          on GitHub
        </span>
      </div>

      {/* Contribution heatmap */}
      {contributions.weeks.length > 0 && <GitHubHeatmap data={data} />}

      {/* Top repos */}
      {topRepos.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            Top Repositories
          </span>
          {topRepos.slice(0, 4).map((repo) => (
            <a
              key={repo.name}
              href={`https://github.com/${profile.login}/${repo.name}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-2 rounded px-1.5 py-1 text-xs transition-colors hover:bg-muted/50"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                {repo.language && (
                  <span className="size-2 shrink-0 rounded-full bg-emerald-500" />
                )}
                <span className="truncate font-medium">{repo.name}</span>
                {repo.language && (
                  <span className="shrink-0 text-muted-foreground">
                    {repo.language}
                  </span>
                )}
              </div>
              {repo.stars > 0 && (
                <span className="shrink-0 text-muted-foreground">
                  {repo.stars}
                </span>
              )}
            </a>
          ))}
        </div>
      )}
    </div>
  )
}
