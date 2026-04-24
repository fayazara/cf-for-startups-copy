import type { FundingSource } from "@/lib/constants"

export interface ApplicationFormData {
  // Step 1: Company
  companyName: string
  website: string
  foundedYear: string
  country: string
  city: string
  address: string

  // Step 2: Contact
  contactName: string
  contactEmail: string
  accountEmail: string
  linkedinUrl: string
  githubHandle: string
  twitterHandle: string
  companyLinkedinUrl: string

  // Step 2 (cont): Cloudflare account (populated via OAuth)
  cloudflareAccountId: string
  cloudflareAccountEmail: string
  cloudflareAccountType: string

  // Step 3: Funding & Accelerator
  fundingSource: FundingSource | ""
  fundingAmount: string
  investors: string
  acceleratorId: string
  acceleratorOther: string
  acceleratorBatch: string
  referredBy: string
}

export const defaultFormData: ApplicationFormData = {
  companyName: "",
  website: "",
  foundedYear: "",
  country: "",
  city: "",
  address: "",
  contactName: "",
  contactEmail: "",
  accountEmail: "",
  linkedinUrl: "",
  githubHandle: "",
  twitterHandle: "",
  companyLinkedinUrl: "",
  cloudflareAccountId: "",
  cloudflareAccountEmail: "",
  cloudflareAccountType: "",
  fundingSource: "",
  fundingAmount: "",
  investors: "",
  acceleratorId: "",
  acceleratorOther: "",
  acceleratorBatch: "",
  referredBy: "",
}

export type FormErrors = Partial<
  Record<keyof ApplicationFormData | "cloudflareAccount", string>
>
