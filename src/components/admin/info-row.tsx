export function InfoRow({
  label,
  value,
  href,
}: {
  label: string
  value: string | number | null | undefined
  href?: string
}) {
  if (!value) return null
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <span className="text-sm text-muted-foreground">{label}</span>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {value}
        </a>
      ) : (
        <span className="text-sm font-medium">{String(value)}</span>
      )}
    </div>
  )
}
