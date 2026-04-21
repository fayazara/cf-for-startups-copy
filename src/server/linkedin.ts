import { createServerFn } from "@tanstack/react-start"
import { env } from "cloudflare:workers"

const LINKEDIN_AUTH_URL = "https://www.linkedin.com/oauth/v2/authorization"
const LINKEDIN_TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken"
const LINKEDIN_USERINFO_URL = "https://api.linkedin.com/v2/userinfo"

export interface LinkedInProfile {
  sub: string
  name: string
  given_name: string
  family_name: string
  picture: string
  email: string
  email_verified: boolean
  locale: { country: string; language: string }
}

/**
 * Generate the LinkedIn OAuth authorization URL.
 * The state parameter carries the wizard step data so we can restore it after redirect.
 */
export const getLinkedInAuthUrl = createServerFn({ method: "GET" })
  .inputValidator((state: string) => state)
  .handler(async ({ data: state }) => {
    const params = new URLSearchParams({
      response_type: "code",
      client_id: env.LINKEDIN_CLIENT_ID,
      redirect_uri: env.LINKEDIN_REDIRECT_URI,
      state,
      scope: "openid profile email",
    })

    return { url: `${LINKEDIN_AUTH_URL}?${params.toString()}` }
  })

/**
 * Exchange the authorization code for an access token and fetch the user's profile.
 */
export const exchangeLinkedInCode = createServerFn({ method: "POST" })
  .inputValidator((code: string) => code)
  .handler(async ({ data: code }) => {
    // Exchange code for access token
    const tokenResponse = await fetch(LINKEDIN_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: env.LINKEDIN_CLIENT_ID,
        client_secret: env.LINKEDIN_CLIENT_SECRET,
        redirect_uri: env.LINKEDIN_REDIRECT_URI,
      }),
    })

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text()
      throw new Error(`LinkedIn token exchange failed: ${errorText}`)
    }

    const tokenData = (await tokenResponse.json()) as {
      access_token: string
      expires_in: number
    }

    // Fetch user profile using OpenID Connect userinfo endpoint
    const profileResponse = await fetch(LINKEDIN_USERINFO_URL, {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
      },
    })

    if (!profileResponse.ok) {
      const errorText = await profileResponse.text()
      throw new Error(`LinkedIn profile fetch failed: ${errorText}`)
    }

    const profile = (await profileResponse.json()) as LinkedInProfile

    return {
      linkedinId: profile.sub,
      name: profile.name,
      firstName: profile.given_name,
      lastName: profile.family_name,
      email: profile.email,
      emailVerified: profile.email_verified,
      picture: profile.picture,
    }
  })
