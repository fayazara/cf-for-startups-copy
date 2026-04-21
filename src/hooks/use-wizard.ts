import { useState, useCallback } from "react"

export interface WizardStep {
  id: string
  title: string
  description: string
}

export function useWizard(steps: WizardStep[]) {
  const [currentStep, setCurrentStep] = useState(0)

  const next = useCallback(() => {
    setCurrentStep((prev) => Math.min(prev + 1, steps.length - 1))
  }, [steps.length])

  const prev = useCallback(() => {
    setCurrentStep((prev) => Math.max(prev - 1, 0))
  }, [])

  const goTo = useCallback(
    (index: number) => {
      if (index >= 0 && index < steps.length) {
        setCurrentStep(index)
      }
    },
    [steps.length]
  )

  return {
    currentStep,
    step: steps[currentStep],
    steps,
    isFirst: currentStep === 0,
    isLast: currentStep === steps.length - 1,
    next,
    prev,
    goTo,
    progress: ((currentStep + 1) / steps.length) * 100,
  }
}
