# AGENTS.md

## Project

Cloudflare for Startups — full-stack app for managing startup credit applications. Public multi-step wizard + admin CRM dashboard + automated AI-powered verification pipeline.

- This in an internal official Cloudflare tool use by Cloudflare for startups team.
- The whole goal of this app is to automate all the verification which the team did and we're now automating it.

## Stack

- **Framework:** TanStack Start (SSR React meta-framework) on Cloudflare Workers
- **Build:** Vite 7, TypeScript 5.9 (strict), pnpm
- **UI:** Tailwind CSS v4, shadcn/ui v4 (base-luma style, `rsc: false`), HugeIcons + Lucide
- **Data:** Cloudflare D1 (SQLite) via Drizzle ORM, Workers AI (Gemma 4 model)
- **Server logic:** TanStack Start `createServerFn` — not API routes

## Commands

```sh
pnpm dev                  # Vite dev server on port 3000
pnpm build                # Production build
pnpm deploy               # Build + wrangler deploy
pnpm typecheck            # tsc --noEmit
pnpm lint                 # ESLint
pnpm format               # Prettier (with tailwindcss plugin)
pnpm cf-typegen           # Regenerate Cloudflare binding types (worker-configuration.d.ts)
pnpm db:generate          # Generate Drizzle migration from schema changes
pnpm db:migrate           # Apply migrations locally (uses wrangler D1 --local)
pnpm db:migrate:remote    # Apply migrations to remote D1
pnpm db:seed              # Seed accelerators + VC partners locally
pnpm db:studio            # Drizzle Studio for DB inspection
```

**After changing `src/db/schema.ts`:** run `pnpm db:generate` then `pnpm db:migrate`.

**After changing Cloudflare bindings in `wrangler.jsonc`:** run `pnpm cf-typegen` to update `worker-configuration.d.ts`.

## Path aliases

Two alias systems both map to `./src/*`:

- `@/*` — tsconfig paths (use this in application code)
- `#/*` — Node.js subpath imports in package.json

## Cloudflare bindings

Accessed via `import { env } from "cloudflare:workers"` — not `process.env`. Defined in `wrangler.jsonc`:

| Binding                  | Type       | Purpose                                           |
| ------------------------ | ---------- | ------------------------------------------------- |
| `DB`                     | D1Database | SQLite database                                   |
| `AI`                     | Ai         | Workers AI                                        |
| `GITHUB_TOKEN`           | secret     | GitHub API access                                 |
| `LINKEDIN_CLIENT_ID`     | secret     | LinkedIn OAuth client ID                          |
| `LINKEDIN_CLIENT_SECRET` | secret     | LinkedIn OAuth client secret                      |
| `PARALLEL_API_KEY`       | secret     | Parallel AI search API key                        |
| `LINKEDIN_REDIRECT_URI`  | var        | LinkedIn OAuth redirect (env-specific)            |
| `AGENT`                  | Service    | Service binding to `cf-for-startups-agent` worker |

Local dev secrets go in `.dev.vars` (gitignored). Remote secrets are set with `wrangler secret put`.

## Key architecture

- **Routes** are file-based in `src/routes/` via TanStack Router. `src/routeTree.gen.ts` is auto-generated — never edit it.
- **Server functions** live in `src/server/` and use `createServerFn` from `@tanstack/react-start`. They access D1/AI through `env` from `cloudflare:workers`.
- **Verification pipeline** (`src/server/verify.ts`) runs 8+ sequential checks (founding date, website, duplicate, LinkedIn, funding, GitHub, etc.) then AI analysis for scoring.
- **Wizard state** is managed by `src/hooks/use-wizard.ts` — a custom multi-step form hook, not a library.
- **DB schema** (`src/db/schema.ts`): 3 tables — `applications`, `accelerators`, `vc_partners`. Migrations in `drizzle/`.

## UI conventions

- shadcn/ui v4 with base-luma style and neutral base color. Components in `src/components/ui/`.
- Icons: prefer `@hugeicons/react` (primary) or `lucide-react`.
- Forms use controlled components with the wizard hook, not react-hook-form.
- Animations use `tw-animate-css` classes and custom keyframes in `src/styles.css`.

## Testing

Vitest is configured but **no test files exist yet**. `pnpm test` runs `vitest run` with jsdom environment.

## Gotchas

- No CI/CD or pre-commit hooks — all checks are manual.
- LinkedIn redirect URI is set as a `vars` binding in `wrangler.jsonc` — update it for production deploys.
- This is **not** a monorepo despite `pnpm-workspace.yaml` existing (it only configures `onlyBuiltDependencies`).
