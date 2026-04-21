import { defineConfig } from "drizzle-kit"

export default defineConfig({
  out: "./drizzle",
  schema: "./src/db/schema.ts",
  dialect: "sqlite",
  driver: "d1-http",
  dbCredentials: {
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID!,
    databaseId: "3e1f68c8-0335-4c59-ba4a-b8335fb649fb",
    token: process.env.CLOUDFLARE_D1_TOKEN!,
  },
})
