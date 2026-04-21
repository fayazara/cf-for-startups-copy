// ─── Types ──────────────────────────────────────────────────────────────

interface SocialPlatform {
  platform: "linkedin" | "company_linkedin" | "twitter" | "github"
  handle?: string
  url?: string
  exists: boolean
  active?: boolean
  lastActivity?: string
  details?: Record<string, unknown>
}

interface WebSearchResult {
  url: string
  title: string
  publishDate?: string
  excerpts: string[]
}

export interface SocialMediaData {
  platforms: SocialPlatform[]
  webSearchResults: WebSearchResult[]
  checkedAt: string
}

// ─── Platform icons ─────────────────────────────────────────────────────

function LinkedInIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  )
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  )
}

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  )
}

// ─── Platform card ──────────────────────────────────────────────────────

function PlatformCard({ platform }: { platform: SocialPlatform }) {
  const config = {
    linkedin: {
      label: "LinkedIn",
      icon: LinkedInIcon,
      color: "text-[#0A66C2]",
      bg: "bg-[#0A66C2]/10",
    },
    company_linkedin: {
      label: "Company LinkedIn",
      icon: LinkedInIcon,
      color: "text-[#0A66C2]",
      bg: "bg-[#0A66C2]/10",
    },
    twitter: {
      label: "X / Twitter",
      icon: XIcon,
      color: "text-foreground",
      bg: "bg-foreground/10",
    },
    github: {
      label: "GitHub",
      icon: GitHubIcon,
      color: "text-foreground",
      bg: "bg-foreground/10",
    },
  }

  const cfg = config[platform.platform]
  const Icon = cfg.icon

  const details = (platform.details || {}) as Record<
    string,
    string | number | boolean | null | undefined
  >

  return (
    <div className="flex items-start gap-2.5 rounded-lg border px-3 py-2.5">
      <div
        className={`flex size-7 shrink-0 items-center justify-center rounded-md ${cfg.bg}`}
      >
        <Icon className={`size-3.5 ${cfg.color}`} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium">{cfg.label}</span>
          {platform.active ? (
            <span className="text-[10px] font-medium text-emerald-600">
              Active
            </span>
          ) : platform.exists ? (
            <span className="text-[10px] font-medium text-amber-600">
              Inactive
            </span>
          ) : (
            <span className="text-[10px] font-medium text-muted-foreground">
              Not found
            </span>
          )}
        </div>

        {/* Handle / URL */}
        {platform.url && (
          <a
            href={platform.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-0.5 block truncate text-[11px] text-primary hover:underline"
          >
            {platform.handle ? `@${platform.handle}` : platform.url}
          </a>
        )}

        {/* Last activity */}
        {platform.lastActivity && (
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            {platform.lastActivity}
          </p>
        )}

        {/* Platform-specific details */}
        {platform.platform === "github" && platform.exists && (
          <div className="mt-1 flex gap-2.5 text-[10px] text-muted-foreground">
            {details.repos != null && (
              <span>
                <span className="font-semibold text-foreground">
                  {String(details.repos)}
                </span>{" "}
                repos
              </span>
            )}
            {details.followers != null && (
              <span>
                <span className="font-semibold text-foreground">
                  {String(details.followers)}
                </span>{" "}
                followers
              </span>
            )}
            {details.contributionsLastYear != null && (
              <span>
                <span className="font-semibold text-foreground">
                  {String(details.contributionsLastYear)}
                </span>{" "}
                contributions/yr
              </span>
            )}
          </div>
        )}

        {platform.platform === "twitter" && details.bio && (
          <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-muted-foreground">
            {String(details.bio)}
          </p>
        )}

        {platform.platform === "twitter" && details.latestTweetExcerpt && (
          <p className="mt-1 line-clamp-2 rounded bg-muted/50 px-2 py-1 text-[10px] leading-relaxed text-muted-foreground italic">
            &ldquo;{String(details.latestTweetExcerpt)}&rdquo;
          </p>
        )}

        {platform.platform === "linkedin" && details.verifiedViaOAuth && (
          <span className="mt-0.5 inline-block text-[10px] text-emerald-600">
            Verified via OAuth
          </span>
        )}

        {details.company && (
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            {String(details.company)}
          </p>
        )}
      </div>
    </div>
  )
}

// ─── Web search results ─────────────────────────────────────────────────

function WebResults({ results }: { results: WebSearchResult[] }) {
  if (results.length === 0) return null

  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] font-medium text-muted-foreground">
        Web References
      </span>
      {results.map((r, i) => (
        <a
          key={i}
          href={r.url}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex flex-col gap-0.5 rounded px-1.5 py-1 transition-colors hover:bg-muted/50"
        >
          <div className="flex items-center gap-1.5">
            <img
              src={`https://www.google.com/s2/favicons?domain=${(() => {
                try {
                  return new URL(r.url).hostname
                } catch {
                  return ""
                }
              })()}&sz=16`}
              alt=""
              className="size-3 rounded-sm"
            />
            <span className="truncate text-[11px] font-medium group-hover:text-primary">
              {r.title || r.url}
            </span>
            {r.publishDate && (
              <span className="shrink-0 text-[10px] text-muted-foreground">
                {new Date(r.publishDate).toLocaleDateString("en-US", {
                  month: "short",
                  year: "numeric",
                })}
              </span>
            )}
          </div>
          {r.excerpts[0] && (
            <p className="line-clamp-2 text-[10px] leading-relaxed text-muted-foreground">
              {r.excerpts[0]}
            </p>
          )}
        </a>
      ))}
    </div>
  )
}

// ─── Main section ───────────────────────────────────────────────────────

export function SocialMediaSection({ data }: { data: SocialMediaData }) {
  // Show all platforms with cards — active ones first, then inactive/not found
  const activePlatforms = data.platforms.filter((p) => p.active)
  const existsButInactive = data.platforms.filter((p) => p.exists && !p.active)
  const notFound = data.platforms.filter((p) => !p.exists)

  return (
    <div className="flex flex-col gap-3">
      {/* Active platforms — full cards */}
      {activePlatforms.length > 0 && (
        <div className="flex flex-col gap-2">
          {activePlatforms.map((p, i) => (
            <PlatformCard key={`${p.platform}-${i}`} platform={p} />
          ))}
        </div>
      )}

      {/* Exists but no recent activity — still show cards */}
      {existsButInactive.length > 0 && (
        <div className="flex flex-col gap-2">
          {existsButInactive.map((p, i) => (
            <PlatformCard key={`${p.platform}-${i}`} platform={p} />
          ))}
        </div>
      )}

      {/* Not found — compact pills */}
      {notFound.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {notFound.map((p, i) => {
            const labels: Record<string, string> = {
              linkedin: "LinkedIn",
              company_linkedin: "Company LinkedIn",
              twitter: "X / Twitter",
              github: "GitHub",
            }
            return (
              <span
                key={`${p.platform}-${i}`}
                className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"
              >
                {labels[p.platform] || p.platform} — not found
              </span>
            )
          })}
        </div>
      )}

      {/* Web search references */}
      {data.webSearchResults.length > 0 && (
        <WebResults results={data.webSearchResults} />
      )}

      {/* Checked timestamp */}
      <span className="text-[10px] text-muted-foreground/60">
        Checked{" "}
        {new Date(data.checkedAt).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
        })}
      </span>
    </div>
  )
}
