import { createFileRoute } from "@tanstack/react-router"
import { ApplicationWizard } from "@/components/apply/wizard"

export const Route = createFileRoute("/")({
  component: ApplyPage,
})

function ApplyPage() {
  return (
    <main className="flex min-h-svh flex-col items-center bg-secondary/50 px-6 py-10">
      <ApplicationWizard />
    </main>
  )
}
