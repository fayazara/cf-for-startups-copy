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

  // Step 3: Funding
  fundingSource: string
  fundingAmount: string
  investors: string

  // Step 4: Accelerator
  acceleratorId: string
  acceleratorOther: string
  acceleratorBatch: string
  referredBy: string
  promoCode: string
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
  fundingSource: "",
  fundingAmount: "",
  investors: "",
  acceleratorId: "",
  acceleratorOther: "",
  acceleratorBatch: "",
  referredBy: "",
  promoCode: "",
}

export type FormErrors = Partial<
  Record<keyof ApplicationFormData | "cloudflareAccount", string>
>
