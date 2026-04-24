/**
 * Salesforce integration — server-side OAuth with stored refresh token.
 *
 * Handles:
 *   - Token management (refresh token → access token)
 *   - Lead fetching and conversion tracking
 *   - Account updates (Contract_Service_Date__c)
 *   - Note creation on accounts
 *
 * Ported from the old admin app's `lib/salesforce.ts`, upgraded to
 * server-side OAuth (refresh token stored as a Cloudflare secret).
 */

import { env } from "cloudflare:workers"

// ─── Configuration ──────────────────────────────────────────────────────────

const SALESFORCE_API_VERSION = "v53.0"

function getSalesforceConfig() {
  const isProd = (env.SALESFORCE_ENV as string) === "prod"

  return {
    apiBase: isProd
      ? `https://cloudflare.my.salesforce.com/services/data/${SALESFORCE_API_VERSION}`
      : `https://cloudflare--stg2.my.salesforce.com/services/data/${SALESFORCE_API_VERSION}`,
    oauthBase: isProd
      ? "https://login.salesforce.com/services/oauth2"
      : "https://test.salesforce.com/services/oauth2",
    lightningBase: isProd
      ? "https://cloudflare.lightning.force.com/lightning"
      : "https://cloudflare--stg2.lightning.force.com/lightning",
  }
}

// ─── Types ──────────────────────────────────────────────────────────────────

export interface SalesforceLead {
  Id: string
  CreatedDate: string
  LastModifiedDate: string
  Name: string
  State: string
  Company: string
  Email: string
  Phone: string
  Status: string // '1. Open' | '2. Contacted' | '3. Approved' | '4. Rejected' | '5. Closed'
  ConvertedAccountId: string | null
}

export interface SalesforceAccount {
  Id: string
  CreatedDate: string
  LastModifiedDate: string
  Contract_Service_Date__c: string | null
}

interface SalesforceCreateResponse {
  id: string
  success: boolean
  errors: string[]
}

interface SalesforceQueryResult<T> {
  totalSize: number
  done: boolean
  records: T[]
}

interface TokenResponse {
  access_token: string
  token_type: string
  instance_url: string
  issued_at: string
}

// ─── Token Management ───────────────────────────────────────────────────────

// Cache the access token in module scope for reuse within a single request lifetime
let cachedAccessToken: string | null = null

/**
 * Get a valid Salesforce access token using the stored refresh token.
 * The refresh token is stored as a Cloudflare secret (SALESFORCE_REFRESH_TOKEN).
 */
async function getAccessToken(): Promise<string> {
  if (cachedAccessToken) return cachedAccessToken

  const config = getSalesforceConfig()

  const params = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: env.SALESFORCE_REFRESH_TOKEN,
    client_id: env.SALESFORCE_CLIENT_ID,
    client_secret: env.SALESFORCE_CLIENT_SECRET,
  })

  const res = await fetch(`${config.oauthBase}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => "Unknown error")
    throw new Error(`Salesforce token refresh failed (${res.status}): ${text}`)
  }

  const data = (await res.json()) as TokenResponse
  cachedAccessToken = data.access_token
  return data.access_token
}

// ─── API Helpers ────────────────────────────────────────────────────────────

function escapeSOQL(value: string): string {
  return value.replace(/'/g, "\\'")
}

async function sfFetch<T>(
  path: string,
  options: {
    method?: string
    body?: unknown
    query?: Record<string, string>
  } = {}
): Promise<T> {
  const config = getSalesforceConfig()
  const token = await getAccessToken()

  const url = new URL(`${config.apiBase}${path}`)
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      url.searchParams.set(k, v)
    }
  }

  const init: RequestInit = {
    method: options.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  }

  if (options.body !== undefined) {
    init.body = JSON.stringify(options.body)
  }

  const res = await fetch(url.toString(), init)

  // PATCH/DELETE return 204 No Content on success
  if (res.status === 204) return undefined as T

  if (!res.ok) {
    const text = await res.text().catch(() => "Unknown error")
    throw new Error(`Salesforce API error (${res.status}): ${text}`)
  }

  return (await res.json()) as T
}

async function sfQuery<T>(soql: string): Promise<T[]> {
  const result = await sfFetch<SalesforceQueryResult<T>>("/query", {
    query: { q: soql },
  })
  return result.records
}

// ─── Lead Operations ────────────────────────────────────────────────────────

/**
 * Fetch a Salesforce lead by ID.
 */
export async function fetchLead(
  leadId: string
): Promise<SalesforceLead | null> {
  try {
    const records = await sfQuery<SalesforceLead>(
      `SELECT FIELDS(ALL) FROM Lead WHERE Id='${escapeSOQL(leadId)}'`
    )
    return records[0] ?? null
  } catch (err) {
    console.error("[Salesforce] Failed to fetch lead:", err)
    return null
  }
}

/**
 * Find a Salesforce lead by email or company name.
 * Tries email first (most specific), falls back to company name.
 * Returns the most recently created match.
 */
export async function findLead(
  email: string,
  companyName: string
): Promise<SalesforceLead | null> {
  try {
    // Try email first — most reliable match
    const byEmail = await sfQuery<SalesforceLead>(
      `SELECT FIELDS(ALL) FROM Lead WHERE Email='${escapeSOQL(email)}' ORDER BY CreatedDate DESC LIMIT 1`
    )
    if (byEmail.length > 0) return byEmail[0]

    // Fall back to company name
    const byCompany = await sfQuery<SalesforceLead>(
      `SELECT FIELDS(ALL) FROM Lead WHERE Company='${escapeSOQL(companyName)}' ORDER BY CreatedDate DESC LIMIT 1`
    )
    return byCompany[0] ?? null
  } catch (err) {
    console.error("[Salesforce] Failed to find lead:", err)
    return null
  }
}

/**
 * Fetch a Salesforce account by ID.
 */
export async function fetchAccount(
  accountId: string
): Promise<SalesforceAccount | null> {
  try {
    const records = await sfQuery<SalesforceAccount>(
      `SELECT FIELDS(ALL) FROM Account WHERE Id='${escapeSOQL(accountId)}'`
    )
    return records[0] ?? null
  } catch (err) {
    console.error("[Salesforce] Failed to fetch account:", err)
    return null
  }
}

/**
 * Update a Salesforce account with partial data.
 */
export async function updateAccount(
  accountId: string,
  data: Partial<SalesforceAccount>
): Promise<void> {
  await sfFetch(`/sobjects/Account/${escapeSOQL(accountId)}`, {
    method: "PATCH",
    body: data,
  })
}

/**
 * Create a ContentNote and link it to an account.
 */
export async function createNote(
  accountId: string,
  title: string,
  message: string
): Promise<void> {
  // Create the note
  const note = await sfFetch<SalesforceCreateResponse>("/sobjects/ContentNote/", {
    method: "POST",
    body: {
      Title: title,
      Content: btoa(message),
    },
  })

  if (!note.success) {
    throw new Error(`Failed to create note: ${note.errors.join(", ")}`)
  }

  // Link the note to the account
  const link = await sfFetch<SalesforceCreateResponse>(
    "/sobjects/ContentDocumentLink/",
    {
      method: "POST",
      body: {
        ContentDocumentId: note.id,
        LinkedEntityId: accountId,
        ShareType: "V",
      },
    }
  )

  if (!link.success) {
    throw new Error(`Failed to link note to account: ${link.errors.join(", ")}`)
  }
}

// ─── Lead Conversion ────────────────────────────────────────────────────────

export interface ConversionResult {
  success: boolean
  converted?: boolean
  redirectUrl?: string
  error?: string
}

/**
 * Handle Salesforce lead conversion.
 *
 * If the lead is already converted in Salesforce:
 *   - Sets Contract_Service_Date__c if not already set
 *   - Adds a note to the account
 *   - Returns { success: true, converted: true }
 *
 * If not yet converted:
 *   - Returns a Salesforce Lightning URL for manual conversion
 *   - Returns { success: true, converted: false, redirectUrl }
 */
export async function convertLead(
  salesforceLeadId: string
): Promise<ConversionResult> {
  const lead = await fetchLead(salesforceLeadId)
  if (!lead) {
    return {
      success: false,
      error: "Salesforce lead not found. Please verify the Salesforce Lead ID.",
    }
  }

  if (lead.ConvertedAccountId) {
    // Lead already converted in Salesforce — update the account
    const today = new Date().toISOString().split("T")[0]
    const account = await fetchAccount(lead.ConvertedAccountId)

    if (account && !account.Contract_Service_Date__c) {
      await updateAccount(lead.ConvertedAccountId, {
        Contract_Service_Date__c: today,
      } as Partial<SalesforceAccount>)
    }

    await createNote(
      lead.ConvertedAccountId,
      `Converted ${today}`,
      `This account was converted through the Startup program on ${today}.`
    )

    return {
      success: true,
      converted: true,
    }
  } else {
    // Lead not yet converted — redirect admin to Salesforce to convert manually
    const config = getSalesforceConfig()
    return {
      success: true,
      converted: false,
      redirectUrl: `${config.lightningBase}/r/Lead/${lead.Id}/view`,
    }
  }
}

// ─── Health Check ───────────────────────────────────────────────────────────

/**
 * Check if the Salesforce integration is healthy (token can be refreshed).
 */
export async function checkSalesforceConnection(): Promise<boolean> {
  try {
    const config = getSalesforceConfig()
    const token = await getAccessToken()

    const params = new URLSearchParams({
      token,
      token_type_hint: "access_token",
      client_id: env.SALESFORCE_CLIENT_ID,
      client_secret: env.SALESFORCE_CLIENT_SECRET,
    })

    const res = await fetch(`${config.oauthBase}/introspect?${params}`)
    if (!res.ok) return false

    const data = (await res.json()) as { active: boolean }
    return data.active
  } catch {
    return false
  }
}
