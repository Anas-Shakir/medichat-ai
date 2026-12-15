import { query } from "../db/client"
import {
  formatFullDate,
  formatSlot,
  generateSlots,
  isPastSlot,
  karachiDateTime,
  karachiWeekday,
  nextWeekdayYmd,
  toKarachiParts,
} from "../lib/dates"
import { clinicNow } from "../config"

export type DoctorRow = {
  id: string
  name: string
  speciality: string
  working_days: number[]
  start_hour: number
  end_hour: number
}

export type AppointmentView = {
  id: string
  patientEmail: string
  patientName: string
  doctorId: string
  doctorName: string
  start: string
  status: "BOOKED" | "CANCELLED"
  reason?: string | null
}

export async function listDoctors() {
  const res = await query<DoctorRow>(
    `SELECT id, name, speciality, working_days, start_hour, end_hour FROM doctors ORDER BY name`
  )
  return res.rows
}

export async function getDoctor(idOrName: string) {
  const q = idOrName.trim().toLowerCase()
  const res = await query<DoctorRow>(
    `SELECT id, name, speciality, working_days, start_hour, end_hour FROM doctors
     WHERE id = $1
        OR lower(name) LIKE $2
        OR lower(speciality) LIKE $2
     LIMIT 1`,
    [q, `%${q}%`]
  )
  return res.rows[0] ?? null
}

function mapApt(row: {
  id: string
  patient_email: string
  patient_name: string
  doctor_id: string
  doctor_name: string
  start_at: Date
  status: "BOOKED" | "CANCELLED"
  reason: string | null
}): AppointmentView {
  return {
    id: row.id,
    patientEmail: row.patient_email,
    patientName: row.patient_name,
    doctorId: row.doctor_id,
    doctorName: row.doctor_name,
    start: new Date(row.start_at).toISOString(),
    status: row.status,
    reason: row.reason,
  }
}

type AptRow = {
  id: string
  patient_email: string
  patient_name: string
  doctor_id: string
  doctor_name: string
  start_at: Date
  status: "BOOKED" | "CANCELLED"
  reason: string | null
}

export async function getAppointmentsForPatient(patientId: string) {
  const res = await query<AptRow>(
    `SELECT a.id, u.email AS patient_email, u.name AS patient_name,
            a.doctor_id, d.name AS doctor_name, a.start_at, a.status, a.reason
     FROM appointments a
     JOIN users u ON u.id = a.patient_id
     JOIN doctors d ON d.id = a.doctor_id
     WHERE a.patient_id = $1 AND a.status = 'BOOKED'
     ORDER BY a.start_at`,
    [patientId]
  )
  return res.rows.map(mapApt)
}

export async function getAllAppointments(filters?: {
  doctorId?: string
  date?: string
}) {
  const params: unknown[] = []
  const where: string[] = []
  if (filters?.doctorId && filters.doctorId !== "all") {
    params.push(filters.doctorId)
    where.push(`a.doctor_id = $${params.length}`)
  }
  if (filters?.date) {
    params.push(filters.date)
    where.push(`(a.start_at AT TIME ZONE 'Asia/Karachi')::date = $${params.length}::date`)
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : ""
  const res = await query<AptRow>(
    `SELECT a.id, u.email AS patient_email, u.name AS patient_name,
            a.doctor_id, d.name AS doctor_name, a.start_at, a.status, a.reason
     FROM appointments a
     JOIN users u ON u.id = a.patient_id
     JOIN doctors d ON d.id = a.doctor_id
     ${clause}
     ORDER BY a.start_at`,
    params
  )
  return res.rows.map(mapApt)
}

export async function getChangeLogs(limit = 30) {
  const res = await query(
    `SELECT cl.id, cl.appointment_id, cl.action, cl.old_start, cl.new_start,
            cl.created_at, u.name AS by_name
     FROM change_logs cl
     LEFT JOIN users u ON u.id = cl.by_user_id
     ORDER BY cl.created_at DESC
     LIMIT $1`,
    [limit]
  )
  return res.rows.map((r) => ({
    id: r.id as string,
    appointmentId: r.appointment_id as string,
    action: r.action as string,
    oldStart: r.old_start ? new Date(r.old_start as Date).toISOString() : undefined,
    newStart: r.new_start ? new Date(r.new_start as Date).toISOString() : undefined,
    by: (r.by_name as string) ?? "system",
    time: new Date(r.created_at as Date).toISOString(),
  }))
}

export async function getAvailableSlots(doctorId: string, dateYmd: string) {
  const doctor = await getDoctor(doctorId)
  if (!doctor) return { ok: false as const, error: "Doctor not found." }

  const dow = karachiWeekday(karachiDateTime(dateYmd, "12:00"))
  if (dow === 0 || dow === 6) {
    const nextMon = nextWeekdayYmd(1, karachiDateTime(dateYmd, "12:00"), true)
    return {
      ok: false as const,
      error: `The clinic is closed on weekends. Next working day: ${nextMon}.`,
      alternatives: [] as string[],
    }
  }
  if (!doctor.working_days.includes(dow)) {
    const alts = doctor.working_days.map((d) =>
      nextWeekdayYmd(d, karachiDateTime(dateYmd, "09:00"), true)
    )
    return {
      ok: false as const,
      error: `${doctor.name} does not work on that day. Working days available soon: ${alts.join(", ")}.`,
      alternatives: alts,
    }
  }

  const booked = await query<{ start_at: Date }>(
    `SELECT start_at FROM appointments
     WHERE doctor_id = $1 AND status = 'BOOKED'
       AND (start_at AT TIME ZONE 'Asia/Karachi')::date = $2::date`,
    [doctor.id, dateYmd]
  )
  const taken = new Set(
    booked.rows.map((r) => {
      const p = toKarachiParts(new Date(r.start_at))
      return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`
    })
  )

  const free = generateSlots(doctor.start_hour, doctor.end_hour)
    .filter((t) => !taken.has(t))
    .filter((t) => !isPastSlot(karachiDateTime(dateYmd, t)))
    .map((t) => ({
      time: t,
      start: karachiDateTime(dateYmd, t).toISOString(),
      label: formatFullDate(karachiDateTime(dateYmd, t)),
    }))

  return { ok: true as const, doctor, date: dateYmd, slots: free }
}

export type PendingPayload =
  | {
      type: "book"
      doctorId: string
      start: string
      reason?: string
    }
  | {
      type: "reschedule"
      appointmentId: string
      newStart: string
    }
  | {
      type: "cancel"
      appointmentId: string
    }

/** @deprecated Prefer agent/pending — kept for legacy chat tool path */
export async function setPending(userId: string, payload: PendingPayload) {
  const { createPending } = await import("../agent/pending")
  await createPending(userId, payload)
}

export async function getPending(userId: string) {
  const { getActivePending } = await import("../agent/pending")
  const row = await getActivePending(userId)
  return row?.payload ?? null
}

export async function clearPending(userId: string) {
  await query(
    `UPDATE pending_actions
     SET status = 'CANCELLED', resolved_at = now()
     WHERE user_id = $1 AND status = 'PENDING'`,
    [userId]
  )
}

async function assertSlotFree(doctorId: string, start: Date, excludeId?: string) {
  if (isPastSlot(start)) {
    return { ok: false as const, error: "That slot is in the past relative to the clinic date." }
  }
  const doctor = await getDoctor(doctorId)
  if (!doctor) return { ok: false as const, error: "Doctor not found." }

  const parts = toKarachiParts(start)
  const dow = karachiWeekday(start)
  if (dow === 0 || dow === 6) {
    return { ok: false as const, error: "The clinic is closed on Saturday and Sunday." }
  }
  if (!doctor.working_days.includes(dow)) {
    return {
      ok: false as const,
      error: `${doctor.name} does not work that day.`,
    }
  }
  const hhmm = `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`
  const allowed = generateSlots(doctor.start_hour, doctor.end_hour)
  if (!allowed.includes(hhmm)) {
    return { ok: false as const, error: "That time is outside working hours or not a 30-minute slot." }
  }

  const clash = await query(
    `SELECT id FROM appointments
     WHERE doctor_id = $1 AND start_at = $2 AND status = 'BOOKED'
       AND ($3::uuid IS NULL OR id <> $3)
     LIMIT 1`,
    [doctorId, start.toISOString(), excludeId ?? null]
  )
  if (clash.rows[0]) {
    return { ok: false as const, error: "That slot is already booked." }
  }
  return { ok: true as const, doctor }
}

export async function confirmPending(userId: string, userName: string) {
  const pending = await getPending(userId)
  if (!pending) {
    return { ok: false as const, error: "Nothing pending to confirm." }
  }

  if (pending.type === "book") {
    const start = new Date(pending.start)
    const check = await assertSlotFree(pending.doctorId, start)
    if (!check.ok) return check

    try {
      const inserted = await query<{ id: string }>(
        `INSERT INTO appointments (doctor_id, patient_id, start_at, status, reason)
         VALUES ($1, $2, $3, 'BOOKED', $4)
         RETURNING id`,
        [pending.doctorId, userId, start.toISOString(), pending.reason ?? null]
      )
      const id = inserted.rows[0].id
      await query(
        `INSERT INTO change_logs (appointment_id, action, new_start, by_user_id)
         VALUES ($1, $2, $3, $4)`,
        [id, `Booked by patient`, start.toISOString(), userId]
      )
      await clearPending(userId)
      return {
        ok: true as const,
        message: `Booked ${check.doctor!.name} on ${formatFullDate(start)}.`,
      }
    } catch {
      return {
        ok: false as const,
        error: "That slot was just taken. Please pick another time.",
      }
    }
  }

  if (pending.type === "reschedule") {
    const existing = await query<{
      id: string
      doctor_id: string
      patient_id: string
      start_at: Date
      status: string
    }>(`SELECT * FROM appointments WHERE id = $1`, [pending.appointmentId])
    const apt = existing.rows[0]
    if (!apt || apt.patient_id !== userId || apt.status !== "BOOKED") {
      return { ok: false as const, error: "Appointment not found." }
    }
    const newStart = new Date(pending.newStart)
    const check = await assertSlotFree(apt.doctor_id, newStart, apt.id)
    if (!check.ok) return check

    try {
      await query(
        `UPDATE appointments SET start_at = $1, updated_at = now() WHERE id = $2`,
        [newStart.toISOString(), apt.id]
      )
      await query(
        `INSERT INTO change_logs (appointment_id, action, old_start, new_start, by_user_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          apt.id,
          `Rescheduled from ${formatSlot(apt.start_at)} by patient`,
          apt.start_at,
          newStart.toISOString(),
          userId,
        ]
      )
      await clearPending(userId)
      return {
        ok: true as const,
        message: `Moved your appointment to ${formatFullDate(newStart)}.`,
      }
    } catch {
      return {
        ok: false as const,
        error: "That slot was just taken. Please pick another time.",
      }
    }
  }

  if (pending.type === "cancel") {
    const existing = await query<{
      id: string
      patient_id: string
      start_at: Date
      status: string
    }>(`SELECT * FROM appointments WHERE id = $1`, [pending.appointmentId])
    const apt = existing.rows[0]
    if (!apt || apt.patient_id !== userId || apt.status !== "BOOKED") {
      return { ok: false as const, error: "Appointment not found." }
    }
    await query(
      `UPDATE appointments SET status = 'CANCELLED', updated_at = now() WHERE id = $1`,
      [apt.id]
    )
    await query(
      `INSERT INTO change_logs (appointment_id, action, old_start, by_user_id)
       VALUES ($1, $2, $3, $4)`,
      [apt.id, `Cancelled by patient`, apt.start_at, userId]
    )
    await clearPending(userId)
    return { ok: true as const, message: "Appointment cancelled." }
  }

  return { ok: false as const, error: "Unknown pending action." }
}

export async function nearestAlternatives(
  doctorId: string,
  aroundDate: string,
  limit = 3
) {
  const alts: { label: string; start: string }[] = []
  for (let i = 0; i < 14 && alts.length < limit; i++) {
    const d = new Date(karachiDateTime(aroundDate, "12:00").getTime() + i * 86400000)
    const ymd = toKarachiParts(d).date
    const avail = await getAvailableSlots(doctorId, ymd)
    if (avail.ok) {
      for (const s of avail.slots) {
        alts.push({ label: s.label, start: s.start })
        if (alts.length >= limit) break
      }
    }
  }
  return alts
}

export { formatFullDate, formatSlot, clinicNow }
