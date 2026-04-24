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
import { getCloudflareAuthUrl } from "@/server/cloudflare"
import type { ApplicationFormData, FormErrors } from "./types"
import { LogosCloudflareIcon } from "../cloudflare-logo"

interface StepContactProps {
  data: ApplicationFormData
  errors: FormErrors
  onChange: (field: keyof ApplicationFormData, value: string) => void
  cloudflareProfile: CloudflareProfileData | null
  onCloudflareProfile: (profile: CloudflareProfileData) => void
}

export interface CloudflareProfileData {
  userId: string
  email: string
  firstName: string
  lastName: string
  accounts: Array<{ id: string; name: string; type?: string }>
}

export function StepContact({
  data,
  errors,
  onChange,
  cloudflareProfile,
  onCloudflareProfile,
}: StepContactProps) {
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

  const handleCloudflareAuth = useCallback(async () => {
    // Generate a CSRF nonce for the state parameter
    const nonce = crypto.randomUUID()
    sessionStorage.setItem("cf_oauth_state", nonce)
    const result = await getCloudflareAuthUrl({ data: nonce })
    window.location.href = result.url
  }, [])

  return (
    <FieldGroup>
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
                  onValueChange={(value) => {
                    onChange("cloudflareAccountId", value ?? "")
                    // Also update account type when switching accounts
                    const selected = cloudflareProfile.accounts.find(
                      (a) => a.id === value
                    )
                    onChange(
                      "cloudflareAccountType",
                      selected?.type ?? ""
                    )
                  }}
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
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="outline"
              className="w-full justify-center gap-2"
              onClick={handleCloudflareAuth}
            >
              <LogosCloudflareIcon />
              Connect Cloudflare Account
            </Button>
          </div>
        )}
        <FieldDescription>
          {cloudflareProfile
            ? "Your Cloudflare account is connected. Credits will be applied to the selected account."
            : "Optional. Connect your Cloudflare account so we can apply credits directly, or skip to continue without connecting."}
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
        <FieldLabel htmlFor="linkedinUrl">LinkedIn Profile</FieldLabel>
        <Input
          id="linkedinUrl"
          type="url"
          placeholder="https://linkedin.com/in/janesmith"
          value={data.linkedinUrl}
          onChange={(e) => onChange("linkedinUrl", e.target.value)}
        />
        <FieldDescription>
          Optional. Your personal LinkedIn profile URL.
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
