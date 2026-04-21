import { useState, useCallback, useEffect } from "react"
import { useNavigate } from "@tanstack/react-router"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { useWizard } from "@/hooks/use-wizard"
import { submitApplication } from "@/server/applications"

import { StepCompany } from "./step-company"
import {
  StepContact,
  type LinkedInProfileData,
  type CloudflareProfileData,
} from "./step-contact"
import { StepFunding } from "./step-funding"
import { StepAccelerator } from "./step-accelerator"
import {
  defaultFormData,
  type ApplicationFormData,
  type FormErrors,
} from "./types"
import type { Accelerator } from "@/db/schema"

const STEPS = [
  {
    id: "company",
    title: "Company",
    description: "Tell us about your company",
  },
  { id: "contact", title: "Contact", description: "Your contact information" },
  { id: "funding", title: "Funding", description: "Your funding details" },
  {
    id: "accelerator",
    title: "Accelerator",
    description: "Accelerator & referral info",
  },
]

interface WizardProps {
  accelerators: Accelerator[]
}

function validateStep(
  step: number,
  data: ApplicationFormData,
  linkedInProfile: LinkedInProfileData | null,
  cloudflareProfile: CloudflareProfileData | null
): FormErrors {
  const errors: FormErrors = {}

  if (step === 0) {
    if (!data.companyName.trim())
      errors.companyName = "Company name is required"
    if (!data.website.trim()) {
      errors.website = "Website is required"
    } else {
      try {
        new URL(data.website)
      } catch {
        errors.website = "Must be a valid URL (include https://)"
      }
    }
    if (!data.foundedYear) {
      errors.foundedYear = "Founded year is required"
    } else {
      const year = parseInt(data.foundedYear)
      const currentYear = new Date().getFullYear()
      if (year < currentYear - 7 || year > currentYear) {
        errors.foundedYear = `Must be between ${currentYear - 7} and ${currentYear}`
      }
    }
  }

  if (step === 1) {
    if (!linkedInProfile) {
      errors.linkedinUrl = "Please verify your LinkedIn identity"
    }
    if (!cloudflareProfile) {
      errors.cloudflareAccount = "Please connect your Cloudflare account"
    } else if (
      cloudflareProfile.accounts.length > 1 &&
      !data.cloudflareAccountId
    ) {
      errors.cloudflareAccount =
        "Please select which account to apply credits to"
    }
    if (!data.contactName.trim()) errors.contactName = "Name is required"
    if (!data.contactEmail.trim()) {
      errors.contactEmail = "Email is required"
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contactEmail)) {
      errors.contactEmail = "Must be a valid email address"
    }
  }

  if (step === 2) {
    if (!data.fundingSource)
      errors.fundingSource = "Please select a funding stage"
  }

  return errors
}

export function ApplicationWizard({ accelerators }: WizardProps) {
  const navigate = useNavigate()
  const wizard = useWizard(STEPS)
  const [formData, setFormData] = useState<ApplicationFormData>(() => {
    // Restore form data from sessionStorage if returning from LinkedIn OAuth
    if (typeof window !== "undefined") {
      const saved = sessionStorage.getItem("wizard_form_data")
      if (saved) {
        try {
          const parsed = JSON.parse(saved)
          return { ...defaultFormData, ...parsed }
        } catch {
          // ignore
        }
      }
    }
    return defaultFormData
  })
  const [linkedInProfile, setLinkedInProfile] =
    useState<LinkedInProfileData | null>(() => {
      if (typeof window !== "undefined") {
        const saved = sessionStorage.getItem("wizard_linkedin_profile")
        if (saved) {
          try {
            return JSON.parse(saved)
          } catch {
            return null
          }
        }
      }
      return null
    })
  const [cloudflareProfile, setCloudflareProfile] =
    useState<CloudflareProfileData | null>(() => {
      if (typeof window !== "undefined") {
        const saved = sessionStorage.getItem("wizard_cloudflare_profile")
        if (saved) {
          try {
            return JSON.parse(saved)
          } catch {
            return null
          }
        }
      }
      return null
    })
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Restore wizard step if returning from LinkedIn OAuth
  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedStep = sessionStorage.getItem("wizard_step")
      if (savedStep) {
        wizard.goTo(parseInt(savedStep))
        sessionStorage.removeItem("wizard_step")
      }
    }
  }, [])

  // Save form data to sessionStorage before LinkedIn redirect
  useEffect(() => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem("wizard_form_data", JSON.stringify(formData))
    }
  }, [formData])

  const handleChange = useCallback(
    (field: keyof ApplicationFormData, value: string) => {
      setFormData((prev) => ({ ...prev, [field]: value }))
      setErrors((prev) => {
        if (prev[field]) {
          const next = { ...prev }
          delete next[field]
          return next
        }
        return prev
      })
    },
    []
  )

  const handleLinkedInProfile = useCallback((profile: LinkedInProfileData) => {
    setLinkedInProfile(profile)
    sessionStorage.setItem("wizard_linkedin_profile", JSON.stringify(profile))
    // Auto-fill name and email from LinkedIn if not already filled
    setFormData((prev) => ({
      ...prev,
      contactName: prev.contactName || profile.name,
      contactEmail: prev.contactEmail || profile.email,
      linkedinUrl: `https://www.linkedin.com/in/${profile.linkedinId}`,
    }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next.linkedinUrl
      return next
    })
  }, [])

  const handleCloudflareProfile = useCallback(
    (profile: CloudflareProfileData) => {
      setCloudflareProfile(profile)
      sessionStorage.setItem(
        "wizard_cloudflare_profile",
        JSON.stringify(profile)
      )
      // Auto-set account ID if there's exactly one account
      const accountId =
        profile.accounts.length === 1 ? profile.accounts[0].id : ""
      setFormData((prev) => ({
        ...prev,
        cloudflareAccountId: prev.cloudflareAccountId || accountId,
        cloudflareAccountEmail: prev.cloudflareAccountEmail || profile.email,
      }))
      setErrors((prev) => {
        const next = { ...prev }
        delete next.cloudflareAccount
        return next
      })
    },
    []
  )

  const handleNext = useCallback(() => {
    // Save step before potential LinkedIn/Cloudflare redirect
    if (typeof window !== "undefined") {
      sessionStorage.setItem("wizard_step", String(wizard.currentStep))
    }
    const stepErrors = validateStep(
      wizard.currentStep,
      formData,
      linkedInProfile,
      cloudflareProfile
    )
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors)
      return
    }
    setErrors({})
    wizard.next()
  }, [wizard, formData, linkedInProfile, cloudflareProfile])

  const handleSubmit = useCallback(async () => {
    setIsSubmitting(true)
    setSubmitError(null)

    try {
      const result = await submitApplication({
        data: {
          companyName: formData.companyName,
          website: formData.website,
          foundedYear: parseInt(formData.foundedYear),
          country: formData.country || null,
          city: formData.city || null,
          address: formData.address || null,
          contactName: formData.contactName,
          contactEmail: formData.contactEmail,
          accountEmail: formData.accountEmail || null,
          linkedinUrl: formData.linkedinUrl || null,
          linkedinAvatarUrl: linkedInProfile?.picture || null,
          cloudflareAccountId: formData.cloudflareAccountId || null,
          cloudflareAccountEmail: formData.cloudflareAccountEmail || null,
          fundingSource:
            (formData.fundingSource as
              | "bootstrapped"
              | "angel"
              | "pre_seed"
              | "seed"
              | "series_a"
              | "series_b_plus"
              | "") || null,
          fundingAmount: formData.fundingAmount || null,
          investors: formData.investors || null,
          acceleratorId:
            formData.acceleratorId &&
            formData.acceleratorId !== "none" &&
            formData.acceleratorId !== "other"
              ? formData.acceleratorId
              : null,
          acceleratorOther: formData.acceleratorOther || null,
          acceleratorBatch: formData.acceleratorBatch || null,
          referredBy: formData.referredBy || null,
          promoCode: formData.promoCode || null,
          githubHandle: formData.githubHandle || null,
          twitterHandle: formData.twitterHandle || null,
          companyLinkedinUrl: formData.companyLinkedinUrl || null,
        },
      })

      // Clean up sessionStorage
      sessionStorage.removeItem("wizard_form_data")
      sessionStorage.removeItem("wizard_step")
      sessionStorage.removeItem("wizard_linkedin_profile")
      sessionStorage.removeItem("wizard_cloudflare_profile")
      sessionStorage.removeItem("cf_oauth_state")

      navigate({ to: "/apply/status/$id", params: { id: result.id } })
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to submit application"
      )
    } finally {
      setIsSubmitting(false)
    }
  }, [formData, navigate])

  return (
    <div className="flex w-full max-w-2xl flex-col gap-6">
      {/* Step indicators */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-1">
          {wizard.steps.map((step, i) => (
            <button
              key={step.id}
              onClick={() => {
                if (i < wizard.currentStep) wizard.goTo(i)
              }}
              className={`group flex flex-1 flex-col items-center gap-2 ${
                i < wizard.currentStep ? "cursor-pointer" : "cursor-default"
              }`}
            >
              <div
                className={`h-1 w-full rounded-full transition-colors ${
                  i <= wizard.currentStep ? "bg-primary" : "bg-muted"
                } ${i < wizard.currentStep ? "group-hover:bg-primary/70" : ""}`}
              />
              <span
                className={`text-xs transition-colors ${
                  i === wizard.currentStep
                    ? "font-medium text-foreground"
                    : i < wizard.currentStep
                      ? "text-muted-foreground group-hover:text-foreground"
                      : "text-muted-foreground/50"
                }`}
              >
                {step.title}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Form card */}
      <Card>
        <CardHeader>
          <CardTitle>{wizard.step.title}</CardTitle>
          <CardDescription>{wizard.step.description}</CardDescription>
        </CardHeader>
        <CardContent>
          {wizard.currentStep === 0 && (
            <StepCompany
              data={formData}
              errors={errors}
              onChange={handleChange}
            />
          )}
          {wizard.currentStep === 1 && (
            <StepContact
              data={formData}
              errors={errors}
              onChange={handleChange}
              linkedInProfile={linkedInProfile}
              onLinkedInProfile={handleLinkedInProfile}
              cloudflareProfile={cloudflareProfile}
              onCloudflareProfile={handleCloudflareProfile}
            />
          )}
          {wizard.currentStep === 2 && (
            <StepFunding
              data={formData}
              errors={errors}
              onChange={handleChange}
            />
          )}
          {wizard.currentStep === 3 && (
            <StepAccelerator
              data={formData}
              errors={errors}
              onChange={handleChange}
              accelerators={accelerators}
            />
          )}
        </CardContent>
      </Card>

      {submitError && (
        <Alert variant="destructive">
          <AlertDescription>{submitError}</AlertDescription>
        </Alert>
      )}

      {/* Disclaimer on last step */}
      {wizard.isLast && (
        <p className="text-center text-xs text-muted-foreground">
          By submitting, you confirm that the information provided is accurate.
          Our verification agent will review your application automatically.
        </p>
      )}

      {/* Navigation */}
      <div className="flex justify-between">
        <Button
          variant="outline"
          onClick={wizard.prev}
          disabled={wizard.isFirst}
        >
          Back
        </Button>

        {wizard.isLast ? (
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? "Submitting..." : "Submit Application"}
          </Button>
        ) : (
          <Button onClick={handleNext}>Continue</Button>
        )}
      </div>
    </div>
  )
}
