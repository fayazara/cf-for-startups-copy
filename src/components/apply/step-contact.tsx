import { useEffect, useCallback } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldLabel,
  FieldGroup,
  FieldDescription,
  FieldError,
} from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { getLinkedInAuthUrl } from "@/server/linkedin"
import { getCloudflareAuthUrl } from "@/server/cloudflare"
import type { ApplicationFormData, FormErrors } from "./types"

interface StepContactProps {
  data: ApplicationFormData
  errors: FormErrors
  onChange: (field: keyof ApplicationFormData, value: string) => void
  linkedInProfile: LinkedInProfileData | null
  onLinkedInProfile: (profile: LinkedInProfileData) => void
  cloudflareProfile: CloudflareProfileData | null
  onCloudflareProfile: (profile: CloudflareProfileData) => void
}

export interface LinkedInProfileData {
  linkedinId: string
  name: string
  firstName: string
  lastName: string
  email: string
  emailVerified: boolean
  picture: string
}

export interface CloudflareProfileData {
  userId: string
  email: string
  firstName: string
  lastName: string
  accounts: Array<{ id: string; name: string }>
}

export function StepContact({
  data,
  errors,
  onChange,
  linkedInProfile,
  onLinkedInProfile,
  cloudflareProfile,
  onCloudflareProfile,
}: StepContactProps) {
  // Check sessionStorage for LinkedIn profile on mount (after redirect)
  useEffect(() => {
    const stored = sessionStorage.getItem("linkedin_profile")
    if (stored) {
      try {
        const profile = JSON.parse(stored) as LinkedInProfileData
        onLinkedInProfile(profile)
        sessionStorage.removeItem("linkedin_profile")
      } catch {
        // ignore
      }
    }
  }, [onLinkedInProfile])

  // Check sessionStorage for Cloudflare profile on mount (after redirect)
  useEffect(() => {
    const stored = sessionStorage.getItem("cloudflare_profile")
    if (stored) {
      try {
        const profile = JSON.parse(stored) as CloudflareProfileData
        onCloudflareProfile(profile)
        sessionStorage.removeItem("cloudflare_profile")
      } catch {
        // ignore
      }
    }
  }, [onCloudflareProfile])

  const handleLinkedInAuth = useCallback(async () => {
    // Save current form state to sessionStorage so we can restore after redirect
    const formState = sessionStorage.getItem("wizard_form_data")
    const state = encodeURIComponent(formState || "{}")
    const result = await getLinkedInAuthUrl({ data: state })
    window.location.href = result.url
  }, [])

  const handleCloudflareAuth = useCallback(async () => {
    // Generate a CSRF nonce for the state parameter
    const nonce = crypto.randomUUID()
    sessionStorage.setItem("cf_oauth_state", nonce)
    const result = await getCloudflareAuthUrl({ data: nonce })
    window.location.href = result.url
  }, [])

  return (
    <FieldGroup>
      {/* LinkedIn Auth */}
      <Field>
        <FieldLabel>LinkedIn Verification</FieldLabel>
        {linkedInProfile ? (
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 px-4 py-3">
            {linkedInProfile.picture && (
              <img
                src={linkedInProfile.picture}
                alt=""
                className="size-10 rounded-full"
              />
            )}
            <div className="flex flex-1 flex-col">
              <span className="text-sm font-medium">
                {linkedInProfile.name}
              </span>
              <span className="text-xs text-muted-foreground">
                {linkedInProfile.email}
              </span>
            </div>
            <span className="text-xs font-medium text-emerald-600">
              Verified
            </span>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="w-full justify-center gap-2"
            onClick={handleLinkedInAuth}
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="currentColor">
              <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
            </svg>
            Sign in with LinkedIn
          </Button>
        )}
        <FieldDescription>
          {linkedInProfile
            ? "Your LinkedIn identity has been verified."
            : "Required. We verify your professional identity through LinkedIn."}
        </FieldDescription>
      </Field>

      {/* Cloudflare Account Auth */}
      <Field data-invalid={!!errors.cloudflareAccount || undefined}>
        <FieldLabel>Cloudflare Account</FieldLabel>
        {cloudflareProfile ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3 rounded-2xl border border-orange-200 bg-orange-50/50 px-4 py-3">
              <div className="flex size-10 items-center justify-center rounded-full bg-orange-100">
                <svg viewBox="0 0 64 64" className="size-6" fill="none">
                  <path
                    d="M43.74 33.2c.18-.62.28-1.27.28-1.94 0-4.57-3.9-8.28-8.72-8.28a9 9 0 0 0-3.17.57c-1.48-2.7-4.35-4.55-7.66-4.55-4.82 0-8.72 3.7-8.72 8.28 0 .55.05 1.09.16 1.6C12.63 29.38 10 32.18 10 35.6c0 3.72 3.17 6.74 7.08 6.74h20.84c3.91 0 7.08-3.02 7.08-6.74 0-1.06-.25-2.06-.7-2.96l-.56.56z"
                    fill="#f6821f"
                  />
                  <path
                    d="M45.2 29.08a8.73 8.73 0 0 1 8.8 8.66c0 4.78-3.94 8.66-8.8 8.66H18.8C13.94 46.4 10 42.52 10 37.74c0-4.78 3.94-8.66 8.8-8.66.82 0 1.6.11 2.36.32A11.03 11.03 0 0 1 32 20c5.08 0 9.42 3.4 10.74 8.06.78-.16 1.6-.24 2.46-.24z"
                    fill="#fbad41"
                  />
                </svg>
              </div>
              <div className="flex flex-1 flex-col">
                <span className="text-sm font-medium">
                  {cloudflareProfile.email}
                </span>
                <span className="text-xs text-muted-foreground">
                  {cloudflareProfile.accounts.length} account
                  {cloudflareProfile.accounts.length !== 1 ? "s" : ""} connected
                </span>
              </div>
              <span className="text-xs font-medium text-orange-600">
                Connected
              </span>
            </div>

            {/* Account selector — shown when user has multiple accounts */}
            {cloudflareProfile.accounts.length > 1 && (
              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Select account for credits
                </label>
                <Select
                  value={data.cloudflareAccountId}
                  onValueChange={(value) =>
                    onChange("cloudflareAccountId", value ?? "")
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Choose an account" />
                  </SelectTrigger>
                  <SelectContent>
                    {cloudflareProfile.accounts.map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.name}{" "}
                        <span className="text-muted-foreground">
                          ({account.id.slice(0, 8)}...)
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="w-full justify-center gap-2"
            onClick={handleCloudflareAuth}
          >
            <svg viewBox="0 0 64 64" className="size-4" fill="none">
              <path
                d="M45.2 29.08a8.73 8.73 0 0 1 8.8 8.66c0 4.78-3.94 8.66-8.8 8.66H18.8C13.94 46.4 10 42.52 10 37.74c0-4.78 3.94-8.66 8.8-8.66.82 0 1.6.11 2.36.32A11.03 11.03 0 0 1 32 20c5.08 0 9.42 3.4 10.74 8.06.78-.16 1.6-.24 2.46-.24z"
                fill="#f6821f"
              />
            </svg>
            Connect Cloudflare Account
          </Button>
        )}
        <FieldDescription>
          {cloudflareProfile
            ? "Your Cloudflare account is connected. Credits will be applied to the selected account."
            : "Required. Connect your Cloudflare account so we can apply credits directly."}
        </FieldDescription>
        {errors.cloudflareAccount && (
          <FieldError>{errors.cloudflareAccount}</FieldError>
        )}
      </Field>

      <Field data-invalid={!!errors.contactName || undefined}>
        <FieldLabel htmlFor="contactName">Full Name</FieldLabel>
        <Input
          id="contactName"
          placeholder="Jane Smith"
          value={data.contactName}
          onChange={(e) => onChange("contactName", e.target.value)}
          aria-invalid={!!errors.contactName || undefined}
        />
        {errors.contactName && <FieldError>{errors.contactName}</FieldError>}
      </Field>

      <Field data-invalid={!!errors.contactEmail || undefined}>
        <FieldLabel htmlFor="contactEmail">Email</FieldLabel>
        <Input
          id="contactEmail"
          type="email"
          placeholder="jane@acme.com"
          value={data.contactEmail}
          onChange={(e) => onChange("contactEmail", e.target.value)}
          aria-invalid={!!errors.contactEmail || undefined}
        />
        <FieldDescription>
          We&apos;ll use this to communicate about your application.
        </FieldDescription>
        {errors.contactEmail && <FieldError>{errors.contactEmail}</FieldError>}
      </Field>

      <Field>
        <FieldLabel htmlFor="githubHandle">GitHub Username</FieldLabel>
        <Input
          id="githubHandle"
          placeholder="octocat"
          value={data.githubHandle}
          onChange={(e) =>
            onChange("githubHandle", e.target.value.replace(/^@/, ""))
          }
        />
        <FieldDescription>
          Optional. Your GitHub username so we can see your work.
        </FieldDescription>
      </Field>

      <Field>
        <FieldLabel htmlFor="twitterHandle">X (Twitter) Handle</FieldLabel>
        <Input
          id="twitterHandle"
          placeholder="acme_hq"
          value={data.twitterHandle}
          onChange={(e) =>
            onChange("twitterHandle", e.target.value.replace(/^@/, ""))
          }
        />
        <FieldDescription>
          Optional. Your company&apos;s X (Twitter) handle.
        </FieldDescription>
      </Field>

      <Field>
        <FieldLabel htmlFor="companyLinkedinUrl">
          Company LinkedIn Page
        </FieldLabel>
        <Input
          id="companyLinkedinUrl"
          type="url"
          placeholder="https://linkedin.com/company/acme"
          value={data.companyLinkedinUrl}
          onChange={(e) => onChange("companyLinkedinUrl", e.target.value)}
        />
        <FieldDescription>
          Optional. Your company&apos;s LinkedIn page URL.
        </FieldDescription>
      </Field>
    </FieldGroup>
  )
}
