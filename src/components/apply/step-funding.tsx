import { Input } from "@/components/ui/input"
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
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import {
  Field,
  FieldLabel,
  FieldGroup,
  FieldDescription,
  FieldError,
} from "@/components/ui/field"
import { Separator } from "@/components/ui/separator"
import { vcList } from "@/lib/vc-list"
import {
  FUNDING_SOURCES,
  FUNDING_SOURCE_LABELS,
  FUNDING_RANGES,
} from "@/lib/constants"
import type { ApplicationFormData, FormErrors } from "./types"

interface StepFundingProps {
  data: ApplicationFormData
  errors: FormErrors
  onChange: (field: keyof ApplicationFormData, value: string) => void
}

const fundingSources = [
  { label: "Select funding stage", value: null as string | null },
  ...FUNDING_SOURCES.filter((v) => v !== "no_external_funding").map(
    (value) => ({
      label: FUNDING_SOURCE_LABELS[value],
      value: value as string | null,
    })
  ),
]

const fundingRanges = [
  { label: "Select range", value: null as string | null },
  ...FUNDING_RANGES.filter((r) => r.value !== "0").map((r) => ({
    label: r.label,
    value: r.value as string | null,
  })),
]

const acceleratorNames = [
  "None",
  ...vcList.filter((vc) => vc.value !== "Other").map((vc) => vc.label),
  "Other",
]

export function StepFunding({ data, errors, onChange }: StepFundingProps) {
  const showOtherField = data.acceleratorId === "Other"
  const hasAccelerator =
    !!data.acceleratorId &&
    data.acceleratorId !== "None" &&
    data.acceleratorId !== "Other"
  const showFundingAmount = data.fundingSource !== "bootstrapped"

  return (
    <FieldGroup>
      {/* ── Funding ── */}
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

      {showFundingAmount && (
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
      )}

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

      <Separator />

      {/* ── Accelerator & Referral ── */}
      <Field>
        <FieldLabel htmlFor="acceleratorId">
          VC / Accelerator Partner
        </FieldLabel>
        <Combobox
          items={acceleratorNames}
          value={data.acceleratorId || null}
          onValueChange={(val) =>
            onChange("acceleratorId", (val as string) ?? "")
          }
        >
          <ComboboxInput
            id="acceleratorId"
            placeholder="Search VC / Accelerator..."
            showClear={!!data.acceleratorId}
          />
          <ComboboxContent>
            <ComboboxEmpty>No matches found.</ComboboxEmpty>
            <ComboboxList>
              {(item) => (
                <ComboboxItem key={item} value={item}>
                  {item}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
        <FieldDescription>
          If you&apos;re part of an affiliated VC or accelerator program, search
          and select it here.
        </FieldDescription>
      </Field>

      {showOtherField && (
        <Field>
          <FieldLabel htmlFor="acceleratorOther">
            VC / Accelerator Name
          </FieldLabel>
          <Input
            id="acceleratorOther"
            placeholder="Name of your VC or accelerator"
            value={data.acceleratorOther}
            onChange={(e) => onChange("acceleratorOther", e.target.value)}
          />
        </Field>
      )}

      {hasAccelerator && (
          <Field>
            <FieldLabel htmlFor="acceleratorBatch">Batch / Cohort</FieldLabel>
            <Input
              id="acceleratorBatch"
              placeholder="e.g. W24, Summer 2024"
              value={data.acceleratorBatch}
              onChange={(e) => onChange("acceleratorBatch", e.target.value)}
            />
          </Field>
        )}

      <Field>
        <FieldLabel htmlFor="referredBy">Referred By</FieldLabel>
        <Input
          id="referredBy"
          placeholder="Name or email of referrer"
          value={data.referredBy}
          onChange={(e) => onChange("referredBy", e.target.value)}
        />
        <FieldDescription>
          Optional. Who referred you to the program?
        </FieldDescription>
      </Field>


    </FieldGroup>
  )
}
