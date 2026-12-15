import { CalendarBlank } from "@phosphor-icons/react"
import { formatClinicDateLabel } from "@/lib/clinic"

export function ClinicDateBadge({ className = "" }: { className?: string }) {
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full border border-brand-ink/10 bg-brand-sun/70 px-3 py-1.5 text-xs font-medium text-brand-ink ${className}`}
    >
      <CalendarBlank className="size-3.5" weight="regular" />
      Clinic date: {formatClinicDateLabel()}
    </div>
  )
}
