import type { CheckSource } from "@/lib/verification"

export function Sources({ sources }: { sources?: CheckSource[] }) {
  if (!sources || sources.length === 0) return null
  const seen = new Set<string>()
  const unique = sources.filter((s) => {
    const clean = s.title.replace(/^www\./, "")
    if (seen.has(clean)) return false
    seen.add(clean)
    return true
  })
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {unique.map((source) => (
        <a
          key={source.url}
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 rounded-full bg-muted/50 px-2 py-0.5 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <img
            src={`https://www.google.com/s2/favicons?domain=${source.title}&sz=16`}
            alt=""
            className="size-3 rounded-sm"
          />
          {source.title.replace(/^www\./, "")}
        </a>
      ))}
    </div>
  )
}
