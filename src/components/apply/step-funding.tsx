import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Field,
  FieldLabel,
  FieldGroup,
  FieldDescription,
  FieldError,
} from "@/components/ui/field"
import type { ApplicationFormData, FormErrors } from "./types"

interface StepFundingProps {
  data: ApplicationFormData
  errors: FormErrors
  onChange: (field: keyof ApplicationFormData, value: string) => void
}

const fundingSources = [
  { label: "Select funding stage", value: null },
  { label: "Bootstrapped / Self-funded", value: "bootstrapped" },
  { label: "Angel Investment", value: "angel" },
  { label: "Pre-Seed", value: "pre_seed" },
  { label: "Seed", value: "seed" },
  { label: "Series A", value: "series_a" },
  { label: "Series B+", value: "series_b_plus" },
]

const fundingRanges = [
  { label: "Select range", value: null },
  { label: "No external funding", value: "0" },
  { label: "Under $100K", value: "0-100k" },
  { label: "$100K - $500K", value: "100k-500k" },
  { label: "$500K - $1M", value: "500k-1m" },
  { label: "$1M - $3M", value: "1m-3m" },
  { label: "$3M - $10M", value: "3m-10m" },
  { label: "$10M+", value: "10m+" },
]

export function StepFunding({ data, errors, onChange }: StepFundingProps) {
  return (
    <FieldGroup>
      <Field data-invalid={!!errors.fundingSource || undefined}>
        <FieldLabel htmlFor="fundingSource">Funding Stage</FieldLabel>
        <Select
          items={fundingSources}
          value={data.fundingSource || null}
          onValueChange={(val) =>
            onChange("fundingSource", (val as string) ?? "")
          }
        >
          <SelectTrigger id="fundingSource" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {fundingSources.map((source) => (
                <SelectItem key={String(source.value)} value={source.value}>
                  {source.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        {errors.fundingSource && (
          <FieldError>{errors.fundingSource}</FieldError>
        )}
      </Field>

      <Field>
        <FieldLabel htmlFor="fundingAmount">Total Funding Raised</FieldLabel>
        <Select
          items={fundingRanges}
          value={data.fundingAmount || null}
          onValueChange={(val) =>
            onChange("fundingAmount", (val as string) ?? "")
          }
        >
          <SelectTrigger id="fundingAmount" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {fundingRanges.map((range) => (
                <SelectItem key={String(range.value)} value={range.value}>
                  {range.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <FieldDescription>
          We verify funding information publicly. Ensure this is accurate.
        </FieldDescription>
      </Field>

      <Field>
        <FieldLabel htmlFor="investors">Key Investors</FieldLabel>
        <Textarea
          id="investors"
          placeholder="e.g. Y Combinator, Sequoia Capital, John Doe (Angel)"
          value={data.investors}
          onChange={(e) => onChange("investors", e.target.value)}
          rows={3}
        />
        <FieldDescription>
          List your key investors, VCs, or accelerators that have invested.
          Comma separated.
        </FieldDescription>
      </Field>
    </FieldGroup>
  )
}
