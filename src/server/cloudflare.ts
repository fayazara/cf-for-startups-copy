import { createServerFn } from "@tanstack/react-start"
import { env } from "cloudflare:workers"

// Cloudflare OAuth endpoints — base URLs vary by environment:
//   Staging: dash.staging.cloudflare.com + api.staging.cloudflare.com
//   Production: dash.cloudflare.com + api.cloudflare.com
// Configured via CF_DASH_BASE_URL and CF_API_BASE_URL in wrangler.jsonc vars.

export interface CloudflareAccount {
  id: string
  name: string
  type?: string
}

export interface CloudflareProfile {
  userId: string
  email: string
  firstName: string
  lastName: string
  accounts: CloudflareAccount[]
}

/**
 * Generate the Cloudflare OAuth authorization URL.
 * State carries a CSRF nonce — the wizard form data is persisted in sessionStorage.
 */
export const getCloudflareAuthUrl = createServerFn({ method: "GET" })
  .inputValidator((state: string) => state)
  .handler(async ({ data: state }) => {
    const baseUrl = env.CF_DASH_BASE_URL
    const params = new URLSearchParams({
      response_type: "code",
      client_id: env.CF_OAUTH_CLIENT_ID,
      redirect_uri: env.CF_OAUTH_REDIRECT_URI,
      scope: "openid offline user:read account:read",
      state,
      audience: "https://api.cloudflare.com",
    })

    return { url: `${baseUrl}/oauth2/auth?${params.toString()}` }
  })

/**
 * Exchange the authorization code for an access token, then fetch the user's
 * profile and account memberships from the Cloudflare API.
 *
 * Uses client_secret_basic auth (Base64-encoded client_id:client_secret in the
 * Authorization header) per the IAM integration guide and the RealtimeKit reference.
 */
export const exchangeCloudflareCode = createServerFn({ method: "POST" })
  .inputValidator((code: string) => code)
  .handler(async ({ data: code }) => {
    // Exchange authorization code for tokens using client_secret_basic
    const credentials = btoa(
      `${env.CF_OAUTH_CLIENT_ID}:${env.CF_OAUTH_CLIENT_SECRET}`
    )

    const baseUrl = env.CF_DASH_BASE_URL
    const tokenResponse = await fetch(`${baseUrl}/oauth2/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${credentials}`,
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: env.CF_OAUTH_REDIRECT_URI,
      }),
    })

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text()
      throw new Error(`Cloudflare token exchange failed: ${errorText}`)
    }

    const tokenData = (await tokenResponse.json()) as {
      access_token: string
      token_type: string
      expires_in: number
      refresh_token?: string
      scope: string
    }

    const accessToken = tokenData.access_token

    // Fetch user profile and accounts in parallel
    const apiBase = `${env.CF_API_BASE_URL}/client/v4`
    const [userResponse, accountsResponse] = await Promise.all([
      fetch(`${apiBase}/user`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      fetch(`${apiBase}/accounts`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    ])

    if (!userResponse.ok) {
      const errorText = await userResponse.text()
      throw new Error(`Cloudflare user fetch failed: ${errorText}`)
    }

    if (!accountsResponse.ok) {
      const errorText = await accountsResponse.text()
      throw new Error(`Cloudflare accounts fetch failed: ${errorText}`)
    }

    const userData = (await userResponse.json()) as {
      success: boolean
      result: {
        id: string
        email: string
        first_name: string
        last_name: string
      }
    }

    const accountsData = (await accountsResponse.json()) as {
      success: boolean
      result: Array<{ id: string; name: string; type: string }>
    }

    if (!userData.success) {
      throw new Error("Failed to fetch Cloudflare user profile")
    }

    if (!accountsData.success) {
      throw new Error("Failed to fetch Cloudflare accounts")
    }

    return {
      userId: userData.result.id,
      email: userData.result.email,
      firstName: userData.result.first_name,
      lastName: userData.result.last_name,
      accounts: accountsData.result.map((a) => ({
        id: a.id,
        name: a.name,
        type: a.type,
      })),
    } satisfies CloudflareProfile
  })
