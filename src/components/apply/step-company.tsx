import { Input } from "@/components/ui/input"
import {
  Field,
  FieldLabel,
  FieldGroup,
  FieldDescription,
  FieldError,
} from "@/components/ui/field"
import { MAX_COMPANY_AGE_YEARS } from "@/lib/constants"
import type { ApplicationFormData, FormErrors } from "./types"

interface StepCompanyProps {
  data: ApplicationFormData
  errors: FormErrors
  onChange: (field: keyof ApplicationFormData, value: string) => void
}

export function StepCompany({ data, errors, onChange }: StepCompanyProps) {
  return (
    <FieldGroup>
      <Field data-invalid={!!errors.companyName || undefined}>
        <FieldLabel htmlFor="companyName">Company Name</FieldLabel>
        <Input
          id="companyName"
          placeholder="Acme Inc."
          value={data.companyName}
          onChange={(e) => onChange("companyName", e.target.value)}
          aria-invalid={!!errors.companyName || undefined}
        />
        {errors.companyName && <FieldError>{errors.companyName}</FieldError>}
      </Field>

      <Field data-invalid={!!errors.website || undefined}>
        <FieldLabel htmlFor="website">Website</FieldLabel>
        <Input
          id="website"
          type="url"
          placeholder="https://acme.com"
          value={data.website}
          onChange={(e) => onChange("website", e.target.value)}
          aria-invalid={!!errors.website || undefined}
        />
        <FieldDescription>
          Your company website. Must be a live site with your software product.
        </FieldDescription>
        {errors.website && <FieldError>{errors.website}</FieldError>}
      </Field>

      <Field data-invalid={!!errors.foundedYear || undefined}>
        <FieldLabel htmlFor="foundedYear">Founded Year</FieldLabel>
        <Input
          id="foundedYear"
          type="number"
          placeholder={String(new Date().getFullYear())}
          min={new Date().getFullYear() - MAX_COMPANY_AGE_YEARS}
          max={new Date().getFullYear()}
          value={data.foundedYear}
          onChange={(e) => onChange("foundedYear", e.target.value)}
          aria-invalid={!!errors.foundedYear || undefined}
        />
        <FieldDescription>Must be within the last 7 years.</FieldDescription>
        {errors.foundedYear && <FieldError>{errors.foundedYear}</FieldError>}
      </Field>

      <div className="grid grid-cols-1 gap-7 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="country">Country</FieldLabel>
          <Input
            id="country"
            placeholder="United States"
            value={data.country}
            onChange={(e) => onChange("country", e.target.value)}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="city">City</FieldLabel>
          <Input
            id="city"
            placeholder="San Francisco"
            value={data.city}
            onChange={(e) => onChange("city", e.target.value)}
          />
        </Field>
      </div>

      <Field>
        <FieldLabel htmlFor="address">Address</FieldLabel>
        <Input
          id="address"
          placeholder="123 Main St"
          value={data.address}
          onChange={(e) => onChange("address", e.target.value)}
        />
      </Field>
    </FieldGroup>
  )
}
