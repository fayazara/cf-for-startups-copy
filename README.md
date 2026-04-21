# Cloudflare for Startups

Internal tool for managing the [Cloudflare for Startups](https://www.cloudflare.com/forstartups) credit program. Startups apply for Cloudflare credits through a multi-step wizard, and an automated verification pipeline scores and triages applications for the team.

## How it works

```mermaid
flowchart TD
    subgraph Applicant
        A[Startup visits /forstartups] --> B[Multi-step wizard]
        B --> B1[Company info]
        B1 --> B2[LinkedIn OAuth + Cloudflare OAuth]
        B2 --> B3[Funding details]
        B3 --> B4[Accelerator / referral]
        B4 --> C[Submit application]
    end

    subgraph Verification Pipeline
        C --> D[Application saved to D1]
        D --> V[Automated verification]
        V --> V1[Founding date check]
        V1 --> V2[Website & product check]
        V2 --> V3[Duplicate detection]
        V3 --> V4[LinkedIn identity]
        V4 --> V5[Cloudflare account]
        V5 --> V6[Funding verification]
        V6 --> V7[GitHub activity]
        V7 --> V8[Credit tier recommendation]
        V8 --> AI[AI analysis & scoring]
    end

    subgraph External Services
        V2 -. fetch .-> WEB[Company website]
        V6 -. search .-> PAR[Parallel AI Search]
        V7 -. API .-> GH[GitHub API]
        AI -. inference .-> WAI[Workers AI - Gemma 4]
    end

    subgraph Admin Dashboard
        AI --> Q[Priority queue]
        Q --> R[Admin reviews at /admin]
        R --> R1{Decision}
        R1 --> |Approve| CR[Assign credit tier]
        R1 --> |Reject| RJ[Rejected]
        R1 --> |Needs info| NI[Request more info]
    end
```

## Stack

| Layer     | Technology                                                         |
| --------- | ------------------------------------------------------------------ |
| Framework | [TanStack Start](https://tanstack.com/start) (SSR React)           |
| Build     | Vite 7, TypeScript 5.9 (strict)                                    |
| UI        | Tailwind CSS v4, [shadcn/ui](https://ui.shadcn.com) v4, HugeIcons  |
| Database  | Cloudflare D1 (SQLite) via [Drizzle ORM](https://orm.drizzle.team) |
| AI        | Workers AI (Gemma 4 model)                                         |
| Search    | [Parallel AI](https://parallel.ai) for web search verification     |
| Runtime   | Cloudflare Workers                                                 |

## Cloudflare Services

- **D1** -- Application data, accelerators, VC partners
- **Workers AI** -- AI scoring and risk analysis of applications
- **Workers** -- SSR, server functions, verification pipeline
- **OAuth** -- LinkedIn (identity verification) + Cloudflare (account linking for credit distribution)

## Project Structure

```
src/
  routes/           File-based routing (TanStack Router)
    index.tsx         Application wizard
    admin/            Admin CRM dashboard
    apply/            Post-submission status page
  server/           Server functions (createServerFn)
    applications.ts   CRUD operations
    verify.ts         Automated verification pipeline
    cloudflare.ts     Cloudflare OAuth
    linkedin.ts       LinkedIn OAuth
    github.ts         GitHub data fetching
  components/
    apply/            Wizard step components
    ui/               shadcn/ui components
  db/
    schema.ts         Drizzle schema (applications, accelerators, vc_partners)
drizzle/            SQL migrations
```

## Setup

```sh
pnpm install
pnpm db:migrate        # Apply migrations locally
pnpm db:seed           # Seed accelerators + VC partners
pnpm dev               # Start dev server on port 3000
```

Secrets go in `.dev.vars` (gitignored):

```
GITHUB_TOKEN=
LINKEDIN_CLIENT_ID=
LINKEDIN_CLIENT_SECRET=
PARALLEL_API_KEY=
CF_OAUTH_CLIENT_ID=
CF_OAUTH_CLIENT_SECRET=
```

## Commands

| Command                  | Description                                    |
| ------------------------ | ---------------------------------------------- |
| `pnpm dev`               | Vite dev server on port 3000                   |
| `pnpm build`             | Production build                               |
| `pnpm deploy`            | Build + wrangler deploy                        |
| `pnpm typecheck`         | `tsc --noEmit`                                 |
| `pnpm db:generate`       | Generate Drizzle migration from schema changes |
| `pnpm db:migrate`        | Apply migrations locally                       |
| `pnpm db:migrate:remote` | Apply migrations to remote D1                  |
| `pnpm db:seed`           | Seed accelerators + VC partners                |

## Verification Checks

The automated pipeline runs these checks sequentially on each application:

1. **Founding date** -- Must be within 6 years
2. **Website** -- Fetches the site, checks for parked domains, searches for product indicators
3. **Duplicate** -- Searches DB for matching domain or email
4. **LinkedIn** -- Confirms OAuth-verified identity
5. **Cloudflare account** -- Confirms OAuth-connected account
6. **Funding** -- Uses Parallel AI search to find funding references online
7. **Enterprise / Bad debt** -- Stubs for future integration
8. **GitHub** -- Fetches profile, repos, and contribution data
9. **Credit tier** -- Recommends $5k / $25k / $100k / $250k based on funding + VC backing

After all checks, Workers AI (Gemma 4) produces a 0-100 score, risk flags, and an approve/reject/needs-info recommendation.
