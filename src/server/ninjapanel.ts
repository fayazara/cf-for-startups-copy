/**
 * NinjaPanel API client — proxies Cloudflare internal billing APIs for:
 *   1. Setting account type to "startup"
 *   2. Setting startup entitlements (bulk_ent_zones = 3)
 *   3. Adding credits to an account
 *
 * Authentication: NinjaPanel session cookie forwarded from the admin's browser.
 * The admin must be logged into NinjaPanel for these operations to succeed.
 *
 * Ported from the old admin app's `lib/billing.ts`.
 */

import { env } from "cloudflare:workers"

// ─── Types ──────────────────────────────────────────────────────────────────

interface NinjaPanelResponse<T = unknown> {
  success: boolean
  errors: Array<{ code: number; message: string }>
  messages: string[]
  result: T
}

export interface AccountInfo {
  account_id: string
  account_type?: string
}

export interface UpgradeResult {
  success: boolean
  statuses: {
    accountType: boolean
    entitlements: boolean
  }
}

export interface CreditResult {
  success: boolean
  error?: string
}

export interface FullDistributionResult {
  success: boolean
  statuses: {
    accountType: boolean
    entitlements: boolean
    credits: boolean
  }
  error?: string
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function getNinjaPanelUrl(): string {
  return env.NINJAPANEL_URL
}

async function npFetch<T = unknown>(
  path: string,
  cookie: string,
  options: {
    method?: string
    body?: unknown
    query?: Record<string, string>
  } = {}
): Promise<T> {
  const base = getNinjaPanelUrl()
  const url = new URL(`${base}${path}`)

  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      url.searchParams.set(k, v)
    }
  }

  const init: RequestInit = {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
    },
    redirect: "manual",
  }

  if (options.body !== undefined) {
    init.body = JSON.stringify(options.body)
  }

  const res = await fetch(url.toString(), init)

  // NinjaPanel redirects when session has expired
  if (res.status >= 300 && res.status < 400) {
    throw new Error(
      "NinjaPanel session expired. Please log in to NinjaPanel and try again."
    )
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "Unknown error")
    throw new Error(`NinjaPanel API error (${res.status}): ${text}`)
  }

  const json = (await res.json()) as NinjaPanelResponse<T>
  if (!json.success) {
    const msg = json.errors?.map((e) => e.message).join(", ") || "Unknown error"
    throw new Error(`NinjaPanel: ${msg}`)
  }

  return json.result
}

// ─── Account Type ───────────────────────────────────────────────────────────

/**
 * Set the Cloudflare account type to "startup".
 * PUT /api/v3/billing/accounts/{accountId}
 */
export async function setStartupAccountType(
  accountId: string,
  npCookie: string
): Promise<boolean> {
  try {
    await npFetch(`/api/v3/billing/accounts/${accountId}`, npCookie, {
      method: "PUT",
      body: { account_type: "startup" },
    })
    return true
  } catch (err) {
    console.error("[NinjaPanel] Failed to set account type:", err)
    return false
  }
}

// ─── Entitlements ───────────────────────────────────────────────────────────

/**
 * Set startup entitlements — grants 3 enterprise zones.
 * PUT /api/v3/billing/entitlements/account/{accountId}/update
 */
export async function setStartupEntitlements(
  accountId: string,
  npCookie: string
): Promise<boolean> {
  try {
    await npFetch(
      `/api/v3/billing/entitlements/account/${accountId}/update`,
      npCookie,
      {
        method: "PUT",
        body: {
          entitlements: [
            {
              feature: { key: "bulk_ent_zones" },
              allocation: { type: "max_count", value: 3 },
              locked: true,
            },
          ],
        },
      }
    )
    return true
  } catch (err) {
    console.error("[NinjaPanel] Failed to set entitlements:", err)
    return false
  }
}

// ─── Credits ────────────────────────────────────────────────────────────────

/**
 * Add credits to a Cloudflare account.
 * POST /api/v3/billing/admin/pof/{accountId}/credits
 *
 * @param accountId — Cloudflare account ID
 * @param amountDollars — Credit amount in dollars (e.g. 10000, 100000, 350000)
 * @param npCookie — NinjaPanel session cookie
 *
 * Note: Amount is converted to cents before sending (multiply by 100).
 * Credits are valid for exactly 1 year from the grant date.
 * Credits can only be set once per account — subsequent attempts will error.
 */
export async function addStartupCredits(
  accountId: string,
  amountDollars: number,
  npCookie: string
): Promise<CreditResult> {
  try {
    const validFrom = new Date()
    const validTo = new Date(validFrom)
    validTo.setFullYear(validTo.getFullYear() + 1)

    await npFetch(`/api/v3/billing/admin/pof/${accountId}/credits`, npCookie, {
      method: "POST",
      body: {
        amount: amountDollars * 100, // Convert dollars to cents
        valid_from: validFrom.toISOString(),
        valid_to: validTo.toISOString(),
        account_type: "startup",
      },
    })
    return { success: true }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to add credits"
    console.error("[NinjaPanel] Failed to add credits:", err)
    return { success: false, error: message }
  }
}

// ─── Upgrade (Account Type + Entitlements) ──────────────────────────────────

/**
 * Upgrade a Cloudflare account to startup tier:
 *   1. Set account_type = "startup"
 *   2. Add startup entitlements (3 enterprise zones)
 */
export async function upgradeAccount(
  accountId: string,
  npCookie: string
): Promise<UpgradeResult> {
  const accountType = await setStartupAccountType(accountId, npCookie)
  const entitlements = await setStartupEntitlements(accountId, npCookie)

  return {
    success: accountType && entitlements,
    statuses: { accountType, entitlements },
  }
}

// ─── Full Distribution (Upgrade + Credits) ──────────────────────────────────

/**
 * Full credit distribution pipeline:
 *   1. Set account_type = "startup"
 *   2. Add startup entitlements (3 enterprise zones)
 *   3. Add credits (valid for 1 year)
 *
 * Steps 1-2 are prerequisites for step 3.
 */
export async function distributeCredits(
  accountId: string,
  amountDollars: number,
  npCookie: string
): Promise<FullDistributionResult> {
  // Step 1 & 2: Upgrade account
  const upgrade = await upgradeAccount(accountId, npCookie)

  if (!upgrade.success) {
    return {
      success: false,
      statuses: { ...upgrade.statuses, credits: false },
      error: "Failed to upgrade account — credits not added.",
    }
  }

  // Step 3: Add credits
  const creditResult = await addStartupCredits(accountId, amountDollars, npCookie)

  return {
    success: creditResult.success,
    statuses: {
      ...upgrade.statuses,
      credits: creditResult.success,
    },
    error: creditResult.error,
  }
}

// ─── Health Check ───────────────────────────────────────────────────────────

/**
 * Check if the NinjaPanel session is still valid.
 */
export async function checkNinjaPanelSession(
  npCookie: string
): Promise<boolean> {
  try {
    await npFetch("/api/v2/zones/9305920/details", npCookie)
    return true
  } catch {
    return false
  }
}

// ─── Account Lookup ─────────────────────────────────────────────────────────

/**
 * Get account details from NinjaPanel.
 * GET /api/v2/accounts/{accountId}
 */
export async function getAccountInfo(
  accountId: string,
  npCookie: string
): Promise<AccountInfo | null> {
  try {
    return await npFetch<AccountInfo>(
      `/api/v2/accounts/${accountId}`,
      npCookie
    )
  } catch {
    return null
  }
}
