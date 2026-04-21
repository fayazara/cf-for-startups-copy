import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { exchangeLinkedInCode } from "@/server/linkedin"
import { Spinner } from "@/components/ui/spinner"

// LinkedIn redirects here with ?code=...&state=...
export const Route = createFileRoute("/linkedin-auth-confirmation")({
  component: LinkedInCallback,
})

function LinkedInCallback() {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function handleCallback() {
      const params = new URLSearchParams(window.location.search)
      const code = params.get("code")
      const errorParam = params.get("error")
      const errorDescription = params.get("error_description")

      if (errorParam) {
        setError(errorDescription || errorParam)
        return
      }

      if (!code) {
        setError("No authorization code received from LinkedIn.")
        return
      }

      try {
        const profile = await exchangeLinkedInCode({ data: code })

        // Store profile in sessionStorage so the wizard can pick it up
        sessionStorage.setItem("linkedin_profile", JSON.stringify(profile))

        // Ensure the wizard will return to the Contact step
        sessionStorage.setItem("wizard_step", "1")

        // Navigate back to the form — the wizard reads from sessionStorage
        navigate({ to: "/" })
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to complete LinkedIn authentication."
        )
      }
    }

    handleCallback()
  }, [navigate])

  if (error) {
    return (
      <main className="flex min-h-svh flex-col items-center justify-center px-6">
        <div className="flex max-w-sm flex-col gap-4 text-center">
          <h1 className="text-lg font-semibold">
            LinkedIn Authentication Failed
          </h1>
          <p className="text-sm text-muted-foreground">{error}</p>
          <button
            onClick={() => navigate({ to: "/" })}
            className="text-sm text-primary underline underline-offset-4"
          >
            Back to Application
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="flex min-h-svh flex-col items-center justify-center px-6">
      <div className="flex flex-col items-center gap-3">
        <Spinner className="size-6" />
        <p className="text-sm text-muted-foreground">
          Completing LinkedIn authentication...
        </p>
      </div>
    </main>
  )
}
