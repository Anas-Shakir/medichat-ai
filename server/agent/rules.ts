import { query } from "../db/client"
import {
  generateSlots,
  isPastSlot,
  karachiDateTime,
  karachiWeekday,
  resolveRelativeDate,
  toKarachiParts,
} from "../lib/dates"
import {
  getAvailableSlots,
  getDoctor,
  nearestAlternatives,
  type DoctorRow,
} from "../services/clinic"
import { clinicNow } from "../config"
import type { Intent } from "./types"

export function resolveIntentDate(intent: Intent): string | null {
  if (!intent.date_phrase) return null
  return resolveRelativeDate(intent.date_phrase)
}

/** Parse "4pm", "16:00", "4:30" into HH:MM */
export function parseTimePhrase(phrase: string | null | undefined): string | null {
  if (!phrase) return null
  const t = phrase.toLowerCase().trim()
  const m = t.match(/\b([01]?\d|2[0-3])([:.]([0-5]\d))?\s*(am|pm)?\b/)
  if (!m) return null
  let hour = Number(m[1])
  const minute = m[3] ? Number(m[3]) : 0
  const ampm = m[4]
  if (ampm === "pm" && hour < 12) hour += 12
  if (ampm === "am" && hour === 12) hour = 0
  if (!ampm && hour >= 1 && hour <= 7) {
    // bare "4" in clinic context usually means 16:00
    hour += 12
  }
  const snapped = minute < 15 ? 0 : minute < 45 ? 30 : 0
  const hourAdj = minute >= 45 ? hour + 1 : hour
  return `${String(hourAdj).padStart(2, "0")}:${String(snapped).padStart(2, "0")}`
}

export type SlotValidation =
  | {
      ok: true
      doctor: DoctorRow
      start: Date
      startIso: string
    }
  | {
      ok: false
      reason: string
      alternatives: { label: string; start: string }[]
      doctor?: DoctorRow
    }

export async function validateSlot(
  doctorQuery: string,
  dateYmd: string,
  timeHhmm: string,
  excludeAppointmentId?: string
): Promise<SlotValidation> {
  const doctor = await getDoctor(doctorQuery)
  if (!doctor) {
    return {
      ok: false,
      reason: "I could not find that doctor. Try dentist, GP, or paediatrician.",
      alternatives: [],
    }
  }

  const start = karachiDateTime(dateYmd, timeHhmm)
  const dow = karachiWeekday(start)

  if (dow === 0 || dow === 6) {
    return {
      ok: false,
      reason: "The clinic is closed on Saturday and Sunday.",
      alternatives: await nearestAlternatives(doctor.id, dateYmd, 3),
      doctor,
    }
  }

  if (!doctor.working_days.includes(dow)) {
    return {
      ok: false,
      reason: `${doctor.name} does not work that day.`,
      alternatives: await nearestAlternatives(doctor.id, dateYmd, 3),
      doctor,
    }
  }

  if (isPastSlot(start)) {
    return {
      ok: false,
      reason: "That slot is in the past relative to clinic time.",
      alternatives: await nearestAlternatives(doctor.id, dateYmd, 3),
      doctor,
    }
  }

  const allowed = generateSlots(doctor.start_hour, doctor.end_hour)
  if (!allowed.includes(timeHhmm)) {
    return {
      ok: false,
      reason: "That time is outside working hours or not a 30-minute slot.",
      alternatives: await nearestAlternatives(doctor.id, dateYmd, 3),
      doctor,
    }
  }

  const clash = await query(
    `SELECT id FROM appointments
     WHERE doctor_id = $1 AND start_at = $2 AND status = 'BOOKED'
       AND ($3::uuid IS NULL OR id <> $3)
     LIMIT 1`,
    [doctor.id, start.toISOString(), excludeAppointmentId ?? null]
  )
  if (clash.rows[0]) {
    const avail = await getAvailableSlots(doctor.id, dateYmd)
    const alts = avail.ok
      ? avail.slots.slice(0, 3).map((s) => ({ label: s.label, start: s.start }))
      : await nearestAlternatives(doctor.id, dateYmd, 3)
    return {
      ok: false,
      reason: "That slot is already taken.",
      alternatives: alts,
      doctor,
    }
  }

  return {
    ok: true,
    doctor,
    start,
    startIso: start.toISOString(),
  }
}

export async function suggestSlotsForDoctor(doctorQuery: string, dateYmd: string) {
  const doctor = await getDoctor(doctorQuery)
  if (!doctor) {
    return {
      ok: false as const,
      reason: "I could not find that doctor.",
      alternatives: [] as { label: string; start: string }[],
    }
  }

  const avail = await getAvailableSlots(doctor.id, dateYmd)
  if (avail.ok && avail.slots.length) {
    return {
      ok: true as const,
      doctor,
      date: dateYmd,
      slots: avail.slots.slice(0, 6).map((s) => ({
        label: s.label,
        start: s.start,
      })),
    }
  }

  return {
    ok: false as const,
    reason: !avail.ok ? avail.error : `No free slots on ${dateYmd}.`,
    alternatives: await nearestAlternatives(doctor.id, dateYmd, 3),
    doctor,
  }
}

export function clinicTodayYmd() {
  return toKarachiParts(clinicNow()).date
}
