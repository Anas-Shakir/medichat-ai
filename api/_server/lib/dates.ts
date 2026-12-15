import { config, clinicNow } from "../config"

export function formatSlot(isoOrDate: string | Date) {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate
  return d.toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: config.clinicTimezone,
  })
}

export function formatFullDate(isoOrDate: string | Date) {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate
  return d.toLocaleString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: config.clinicTimezone,
  })
}

export function karachiWeekday(date: Date): number {
  const wd = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: config.clinicTimezone,
  }).format(date)
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  }
  return map[wd] ?? -1
}

export function toKarachiParts(date: Date) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: config.clinicTimezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
  const parts = Object.fromEntries(
    fmt.formatToParts(date).map((p) => [p.type, p.value])
  )
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour === "24" ? "0" : parts.hour),
    minute: Number(parts.minute),
  }
}

export function karachiDateTime(dateYmd: string, hhmm: string): Date {
  return new Date(`${dateYmd}T${hhmm}:00+05:00`)
}

export function addDaysYmd(ymd: string, days: number): string {
  const d = karachiDateTime(ymd, "12:00")
  d.setTime(d.getTime() + days * 24 * 60 * 60 * 1000)
  return toKarachiParts(d).date
}

/** Next occurrence of weekday (1=Mon…5=Fri). If today matches and preferFuture, +7. */
export function nextWeekdayYmd(
  targetDow: number,
  from = clinicNow(),
  preferFuture = true
): string {
  const base = toKarachiParts(from).date
  const cur = karachiWeekday(from)
  let offset = (targetDow - cur + 7) % 7
  if (offset === 0 && preferFuture) offset = 7
  return addDaysYmd(base, offset)
}

export function resolveRelativeDate(word: string, from = clinicNow()): string | null {
  const base = toKarachiParts(from).date
  const w = word.toLowerCase().trim()

  if (w === "today" || w === "aaj") return base
  if (w === "tomorrow" || w === "kal") return addDaysYmd(base, 1)
  if (
    w.includes("day after tomorrow") ||
    w === "parson" ||
    w.includes("parson")
  ) {
    return addDaysYmd(base, 2)
  }

  const weekdays: Record<string, number> = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
  }

  for (const [name, target] of Object.entries(weekdays)) {
    if (!w.includes(name)) continue
    const wantNext = w.includes("next")
    return nextWeekdayYmd(target, from, wantNext || true)
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(w)) return w
  return null
}

export function generateSlots(
  startHour: number,
  endHour: number
): string[] {
  const slots: string[] = []
  for (let h = startHour; h < endHour; h++) {
    for (const m of [0, 30]) {
      const startMinutes = h * 60 + m
      const endMinutes = endHour * 60
      if (startMinutes + 30 > endMinutes) continue
      slots.push(
        `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
      )
    }
  }
  return slots
}

export function isPastSlot(start: Date): boolean {
  return start.getTime() < clinicNow().getTime()
}
