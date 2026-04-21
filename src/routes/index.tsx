import { createFileRoute } from "@tanstack/react-router"
import { getAccelerators } from "@/server/applications"
import { ApplicationWizard } from "@/components/apply/wizard"

export const Route = createFileRoute("/")({
  loader: async () => {
    const accelerators = await getAccelerators()
    return { accelerators }
  },
  component: ApplyPage,
})

function ApplyPage() {
  const { accelerators } = Route.useLoaderData()

  return (
    <main className="flex min-h-svh flex-col items-center bg-secondary/50 px-6 py-10">
      <ApplicationWizard accelerators={accelerators} />
    </main>
  )
}
