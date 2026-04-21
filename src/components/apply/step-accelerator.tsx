import { useMemo } from "react"
import { Input } from "@/components/ui/input"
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
} from "@/components/ui/field"
import type { ApplicationFormData, FormErrors } from "./types"
import type { Accelerator } from "@/db/schema"

interface StepAcceleratorProps {
  data: ApplicationFormData
  errors: FormErrors
  onChange: (field: keyof ApplicationFormData, value: string) => void
  accelerators: Accelerator[]
}

export function StepAccelerator({
  data,
  errors: _errors,
  onChange,
  accelerators,
}: StepAcceleratorProps) {
  const showOtherField = data.acceleratorId === "other"

  const acceleratorItems = useMemo(() => {
    return [
      { label: "Select accelerator (optional)", value: null },
      { label: "None", value: "none" },
      ...accelerators.map((acc) => ({ label: acc.name, value: acc.id })),
      { label: "Other", value: "other" },
    ]
  }, [accelerators])

  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor="acceleratorId">Accelerator Program</FieldLabel>
        <Select
          items={acceleratorItems}
          value={data.acceleratorId || null}
          onValueChange={(val) =>
            onChange("acceleratorId", (val as string) ?? "")
          }
        >
          <SelectTrigger id="acceleratorId" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {acceleratorItems.map((item) => (
                <SelectItem key={String(item.value)} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <FieldDescription>
          If you&apos;re part of an affiliated accelerator program, select it
          here.
        </FieldDescription>
      </Field>

      {showOtherField && (
        <Field>
          <FieldLabel htmlFor="acceleratorOther">Accelerator Name</FieldLabel>
          <Input
            id="acceleratorOther"
            placeholder="Name of your accelerator"
            value={data.acceleratorOther}
            onChange={(e) => onChange("acceleratorOther", e.target.value)}
          />
        </Field>
      )}

      {data.acceleratorId && data.acceleratorId !== "none" && (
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

      <Field>
        <FieldLabel htmlFor="promoCode">Promo Code</FieldLabel>
        <Input
          id="promoCode"
          placeholder="Enter promo code if you have one"
          value={data.promoCode}
          onChange={(e) => onChange("promoCode", e.target.value)}
        />
      </Field>
    </FieldGroup>
  )
}
