import { env } from "cloudflare:workers"

// ─── Types ─────────────────────────────────────────────────────────────────

export interface GitHubProfile {
  login: string
  name: string | null
  bio: string | null
  company: string | null
  location: string | null
  publicRepos: number
  followers: number
  following: number
  createdAt: string
  avatarUrl: string
}

export interface GitHubRepo {
  name: string
  description: string | null
  language: string | null
  stars: number
  forks: number
  updatedAt: string
  isArchived: boolean
}

export interface ContributionDay {
  date: string
  count: number
}

export interface GitHubData {
  profile: GitHubProfile
  topRepos: GitHubRepo[]
  contributions: {
    totalLastYear: number
    weeks: ContributionDay[][]
  }
  fetchedAt: string
}

// ─── Fetch helpers ─────────────────────────────────────────────────────────

const GH_HEADERS = () => ({
  "User-Agent": "CloudflareStartups/1.0",
  Accept: "application/vnd.github.v3+json",
  ...(env.GITHUB_TOKEN ? { Authorization: `Bearer ${env.GITHUB_TOKEN}` } : {}),
})

async function ghRest<T>(path: string): Promise<T | null> {
  try {
    const resp = await fetch(`https://api.github.com${path}`, {
      headers: GH_HEADERS(),
      signal: AbortSignal.timeout(10000),
    })
    if (!resp.ok) return null
    return (await resp.json()) as T
  } catch {
    return null
  }
}

async function ghGraphQL<T>(query: string): Promise<T | null> {
  if (!env.GITHUB_TOKEN) return null
  try {
    const resp = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        "User-Agent": "CloudflareStartups/1.0",
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(15000),
    })
    if (!resp.ok) {
      console.error(
        "GitHub GraphQL HTTP error:",
        resp.status,
        await resp.text().catch(() => "")
      )
      return null
    }
    const data = (await resp.json()) as { data: T; errors?: unknown[] }
    if (data.errors) {
      console.error(
        "GitHub GraphQL errors:",
        JSON.stringify(data.errors).slice(0, 300)
      )
      return null
    }
    return data.data
  } catch {
    return null
  }
}

// ─── Main fetch function ───────────────────────────────────────────────────

export async function fetchGitHubData(
  handle: string
): Promise<GitHubData | null> {
  const login = handle.replace(/^@/, "").trim()
  if (!login) return null

  // Fetch profile (REST), repos (GraphQL), and contributions (GraphQL) in parallel
  const [profileRaw, reposRaw, contributionsRaw] = await Promise.all([
    ghRest<Record<string, unknown>>(`/users/${login}`),
    ghGraphQL<{
      user: {
        repositories: {
          nodes: {
            name: string
            description: string | null
            primaryLanguage: { name: string } | null
            stargazerCount: number
            forkCount: number
            updatedAt: string
            isArchived: boolean
            isFork: boolean
          }[]
        }
      }
    }>(`{
      user(login: "${login}") {
        repositories(first: 10, orderBy: {field: STARGAZERS, direction: DESC}, ownerAffiliations: OWNER) {
          nodes {
            name
            description
            primaryLanguage { name }
            stargazerCount
            forkCount
            updatedAt
            isArchived
            isFork
          }
        }
      }
    }`),
    ghGraphQL<{
      user: {
        contributionsCollection: {
          contributionCalendar: {
            totalContributions: number
            weeks: {
              contributionDays: { contributionCount: number; date: string }[]
            }[]
          }
        }
      }
    }>(`{
      user(login: "${login}") {
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                contributionCount
                date
              }
            }
          }
        }
      }
    }`),
  ])

  if (!profileRaw) return null

  const profile: GitHubProfile = {
    login: profileRaw.login as string,
    name: profileRaw.name as string | null,
    bio: profileRaw.bio as string | null,
    company: profileRaw.company as string | null,
    location: profileRaw.location as string | null,
    publicRepos: profileRaw.public_repos as number,
    followers: profileRaw.followers as number,
    following: profileRaw.following as number,
    createdAt: profileRaw.created_at as string,
    avatarUrl: profileRaw.avatar_url as string,
  }

  let repoNodes = reposRaw?.user?.repositories?.nodes ?? []
  let topRepos: GitHubRepo[] = repoNodes
    .filter((r) => !r.isFork)
    .slice(0, 6)
    .map((r) => ({
      name: r.name,
      description: r.description,
      language: r.primaryLanguage?.name ?? null,
      stars: r.stargazerCount,
      forks: r.forkCount,
      updatedAt: r.updatedAt,
      isArchived: r.isArchived,
    }))

  // Fallback: if GraphQL repos failed, use REST API
  if (topRepos.length === 0) {
    const restRepos = await ghRest<Record<string, unknown>[]>(
      `/users/${login}/repos?per_page=100&type=owner`
    )
    if (restRepos) {
      topRepos = restRepos
        .filter((r) => !r.fork)
        .sort(
          (a, b) =>
            (b.stargazers_count as number) - (a.stargazers_count as number)
        )
        .slice(0, 6)
        .map((r) => ({
          name: r.name as string,
          description: r.description as string | null,
          language: r.language as string | null,
          stars: r.stargazers_count as number,
          forks: r.forks_count as number,
          updatedAt: r.updated_at as string,
          isArchived: r.archived as boolean,
        }))
    }
  }

  const calendar =
    contributionsRaw?.user?.contributionsCollection?.contributionCalendar
  const contributions = {
    totalLastYear: calendar?.totalContributions ?? 0,
    weeks: (calendar?.weeks ?? []).map((w) =>
      w.contributionDays.map((d) => ({
        date: d.date,
        count: d.contributionCount,
      }))
    ),
  }

  return {
    profile,
    topRepos,
    contributions,
    fetchedAt: new Date().toISOString(),
  }
}
