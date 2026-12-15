import { query } from "../db/client"
import { formatFullDate, formatSlot, toKarachiParts } from "../lib/dates"
import type { SessionUser } from "../lib/auth"
import {
  getAppointmentsForPatient,
  getDoctor,
  listDoctors,
  nearestAlternatives,
} from "../services/clinic"
import {
  checkInputLength,
  checkRateLimit,
  detectEmergency,
  detectPrivacyProbe,
  EMERGENCY_REPLY,
  PRIVACY_REPLY,
} from "./guards"
import { parseIntent } from "./intent"
import {
  cleanText,
  composeConfirmBook,
  composeConfirmCancel,
  composeConfirmReschedule,
  composeDenied,
  composeDone,
  composeHelp,
  composeUnavailable,
} from "./composer"
import {
  createPending,
  getActivePending,
  markPending,
} from "./pending"
import {
  clinicTodayYmd,
  parseTimePhrase,
  resolveIntentDate,
  suggestSlotsForDoctor,
  validateSlot,
} from "./rules"
import type { PendingPayload, StreamEvent } from "./types"

async function saveMessages(userId: string, userMsg: string, assistantMsg: string) {
  await query(
    `INSERT INTO chat_messages (user_id, role, content) VALUES ($1, 'user', $2)`,
    [userId, userMsg]
  )
  await query(
    `INSERT INTO chat_messages (user_id, role, content) VALUES ($1, 'assistant', $2)`,
    [userId, assistantMsg]
  )
}

function isAffirmative(text: string) {
  return /^(yes|y|haan|han|confirm|theek|ok|okay)\b/i.test(text.trim())
}

function isNegative(text: string) {
  const t = text.trim().toLowerCase()
  return (
    /^(no|n|nahi|cancel|mat)\b/.test(t) ||
    t.includes("leave it") ||
    t.includes("never mind")
  )
}

function looksLikeTimeChoice(text: string) {
  return /\b([01]?\d|2[0-3])([:.]([0-5]\d))?\s*(am|pm)?\b/i.test(text)
}

async function executePending(
  user: SessionUser,
  pendingId: string,
  payload: PendingPayload,
  lang: "en" | "roman_urdu"
): Promise<StreamEvent> {
  if (payload.type === "book") {
    const parts = toKarachiParts(new Date(payload.start))
    const hhmm = `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`
    const check = await validateSlot(payload.doctorId, parts.date, hhmm)
    if (!check.ok) {
      await markPending(pendingId, user.id, "CANCELLED")
      const reply = composeUnavailable(lang, check.reason, check.alternatives)
      await saveMessages(user.id, "(confirm)", reply)
      return {
        type: "final",
        reply,
        alternatives: check.alternatives,
      }
    }
    try {
      const inserted = await query<{ id: string }>(
        `INSERT INTO appointments (doctor_id, patient_id, start_at, status, reason)
         VALUES ($1, $2, $3, 'BOOKED', $4)
         RETURNING id`,
        [
          payload.doctorId,
          user.id,
          check.startIso,
          payload.reason ?? null,
        ]
      )
      await query(
        `INSERT INTO change_logs (appointment_id, action, new_start, by_user_id)
         VALUES ($1, $2, $3, $4)`,
        [
          inserted.rows[0].id,
          "Booked by patient",
          check.startIso,
          user.id,
        ]
      )
      await markPending(pendingId, user.id, "DONE")
      const reply = composeDone(
        lang,
        `Booked ${check.doctor.name} on ${formatFullDate(check.startIso)}.`
      )
      await saveMessages(user.id, "(confirm)", reply)
      return { type: "final", reply }
    } catch (err: unknown) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code: string }).code)
          : ""
      const alts = await nearestAlternatives(payload.doctorId, parts.date, 3)
      await markPending(pendingId, user.id, "CANCELLED")
      const reply = composeUnavailable(
        lang,
        code === "23505"
          ? "That slot was just taken."
          : "Could not complete the booking.",
        alts
      )
      await saveMessages(user.id, "(confirm)", reply)
      return { type: "final", reply, alternatives: alts }
    }
  }

  if (payload.type === "reschedule") {
    const existing = await query<{
      id: string
      doctor_id: string
      patient_id: string
      start_at: Date
      status: string
    }>(`SELECT * FROM appointments WHERE id = $1`, [payload.appointmentId])
    const apt = existing.rows[0]
    if (!apt || apt.patient_id !== user.id || apt.status !== "BOOKED") {
      await markPending(pendingId, user.id, "CANCELLED")
      const reply = cleanText(
        lang === "roman_urdu"
          ? "Appointment nahi mili."
          : "Appointment not found."
      )
      await saveMessages(user.id, "(confirm)", reply)
      return { type: "final", reply }
    }
    const parts = toKarachiParts(new Date(payload.newStart))
    const hhmm = `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`
    const check = await validateSlot(
      apt.doctor_id,
      parts.date,
      hhmm,
      apt.id
    )
    if (!check.ok) {
      await markPending(pendingId, user.id, "CANCELLED")
      const reply = composeUnavailable(lang, check.reason, check.alternatives)
      await saveMessages(user.id, "(confirm)", reply)
      return { type: "final", reply, alternatives: check.alternatives }
    }
    try {
      await query(
        `UPDATE appointments SET start_at = $1, updated_at = now() WHERE id = $2`,
        [check.startIso, apt.id]
      )
      await query(
        `INSERT INTO change_logs (appointment_id, action, old_start, new_start, by_user_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          apt.id,
          `Rescheduled from ${formatSlot(apt.start_at)} by patient`,
          apt.start_at,
          check.startIso,
          user.id,
        ]
      )
      await markPending(pendingId, user.id, "DONE")
      const reply = composeDone(
        lang,
        `Moved your appointment to ${formatFullDate(check.startIso)}.`
      )
      await saveMessages(user.id, "(confirm)", reply)
      return { type: "final", reply }
    } catch {
      const alts = await nearestAlternatives(apt.doctor_id, parts.date, 3)
      await markPending(pendingId, user.id, "CANCELLED")
      const reply = composeUnavailable(
        lang,
        "That slot was just taken.",
        alts
      )
      await saveMessages(user.id, "(confirm)", reply)
      return { type: "final", reply, alternatives: alts }
    }
  }

  if (payload.type === "cancel") {
    const existing = await query<{
      id: string
      patient_id: string
      start_at: Date
      status: string
      doctor_id: string
    }>(`SELECT * FROM appointments WHERE id = $1`, [payload.appointmentId])
    const apt = existing.rows[0]
    if (!apt || apt.patient_id !== user.id || apt.status !== "BOOKED") {
      await markPending(pendingId, user.id, "CANCELLED")
      const reply = cleanText(
        lang === "roman_urdu"
          ? "Appointment nahi mili."
          : "Appointment not found."
      )
      await saveMessages(user.id, "(confirm)", reply)
      return { type: "final", reply }
    }
    await query(
      `UPDATE appointments SET status = 'CANCELLED', updated_at = now() WHERE id = $1`,
      [apt.id]
    )
    await query(
      `INSERT INTO change_logs (appointment_id, action, old_start, by_user_id)
       VALUES ($1, $2, $3, $4)`,
      [apt.id, "Cancelled by patient", apt.start_at, user.id]
    )
    await markPending(pendingId, user.id, "DONE")
    const reply = composeDone(lang, "Appointment cancelled.")
    await saveMessages(user.id, "(confirm)", reply)
    return { type: "final", reply }
  }

  return { type: "error", error: "Unknown pending action." }
}

export async function* runChatOrchestrator(
  user: SessionUser,
  message: string
): AsyncGenerator<StreamEvent> {
  const lengthErr = checkInputLength(message)
  if (lengthErr) {
    yield { type: "final", reply: lengthErr }
    return
  }

  const rateErr = await checkRateLimit(user.id)
  if (rateErr) {
    yield { type: "final", reply: rateErr }
    return
  }

  if (detectEmergency(message)) {
    await saveMessages(user.id, message, EMERGENCY_REPLY)
    yield { type: "final", reply: EMERGENCY_REPLY }
    return
  }

  if (detectPrivacyProbe(message)) {
    await saveMessages(user.id, message, PRIVACY_REPLY)
    yield { type: "final", reply: PRIVACY_REPLY }
    return
  }

  yield { type: "status", message: "Checking your request..." }

  const active = await getActivePending(user.id)

  const awaitingSlotPick =
    active?.payload.type === "book" &&
    active.payload.reason === "__awaiting_slot__"

  // Fast path: pending confirm + yes/no (skip soft "pick a slot" context)
  if (active && !awaitingSlotPick && isAffirmative(message)) {
    yield { type: "status", message: "Confirming your booking..." }
    yield await executePending(user, active.id, active.payload, "en")
    return
  }
  if (active && isNegative(message)) {
    await markPending(active.id, user.id, "CANCELLED")
    const reply = composeDenied("en")
    await saveMessages(user.id, message, reply)
    yield { type: "final", reply }
    return
  }

  // Fast path: slot_choice while pending alternatives context — treat as new book time
  // Prefer LLM for ambiguous cases; fast-path only clear times with active pending book
  if (
    active &&
    active.payload.type === "book" &&
    looksLikeTimeChoice(message) &&
    message.trim().length < 20
  ) {
    yield { type: "status", message: "Checking that time..." }
    const time = parseTimePhrase(message)
    if (time) {
      const doctor = await getDoctor(active.payload.doctorId)
      const dateHint = toKarachiParts(new Date(active.payload.start)).date
      if (doctor) {
        const check = await validateSlot(doctor.id, dateHint, time)
        if (!check.ok) {
          const reply = composeUnavailable("en", check.reason, check.alternatives)
          await saveMessages(user.id, message, reply)
          yield {
            type: "final",
            reply,
            alternatives: check.alternatives,
          }
          return
        }
        const pending = await createPending(user.id, {
          type: "book",
          doctorId: check.doctor.id,
          start: check.startIso,
          reason: active.payload.reason,
        })
        const reply = composeConfirmBook(
          "en",
          check.doctor.name,
          check.startIso
        )
        await saveMessages(user.id, message, reply)
        yield {
          type: "final",
          reply,
          needsConfirmation: true,
          pendingId: pending.id,
        }
        return
      }
    }
  }

  yield { type: "status", message: "Understanding what you need..." }
  const intent = await parseIntent(message)
  const lang = intent.language

  if (intent.intent === "confirm" && active && !awaitingSlotPick) {
    yield { type: "status", message: "Confirming..." }
    yield await executePending(user, active.id, active.payload, lang)
    return
  }
  if (intent.intent === "deny" && active) {
    await markPending(active.id, user.id, "CANCELLED")
    const reply = composeDenied(lang)
    await saveMessages(user.id, message, reply)
    yield { type: "final", reply }
    return
  }

  if (intent.intent === "list_doctors" || intent.intent === "chitchat") {
    if (intent.intent === "list_doctors") {
      const docs = await listDoctors()
      const lines = docs
        .map(
          (d) =>
            `• ${d.name} (${d.speciality}) — ${d.start_hour}:00-${d.end_hour}:00`
        )
        .join("\n")
      const reply = cleanText(
        lang === "roman_urdu"
          ? `Hamare doctors:\n${lines}`
          : `Our doctors:\n${lines}`
      ).replace(/—/g, "-")
      await saveMessages(user.id, message, reply)
      yield { type: "final", reply }
      return
    }
  }

  if (intent.intent === "list_appointments") {
    const apts = await getAppointmentsForPatient(user.id)
    const reply =
      apts.length === 0
        ? cleanText(
            lang === "roman_urdu"
              ? "Abhi koi booked appointment nahi hai."
              : "You have no booked appointments."
          )
        : cleanText(
            (lang === "roman_urdu"
              ? "Aap ki appointments:\n"
              : "Your appointments:\n") +
              apts
                .map(
                  (a) =>
                    `• ${a.doctorName} — ${formatFullDate(a.start)} (${a.id.slice(0, 8)})`
                )
                .join("\n")
          ).replace(/—/g, "-")
    await saveMessages(user.id, message, reply)
    yield { type: "final", reply }
    return
  }

  if (intent.intent === "cancel") {
    const apts = await getAppointmentsForPatient(user.id)
    const apt =
      (intent.appointment_id &&
        apts.find((a) => a.id === intent.appointment_id)) ||
      apts[0]
    if (!apt) {
      const reply = cleanText(
        lang === "roman_urdu"
          ? "Cancel karne ke liye koi appointment nahi mili."
          : "No appointment found to cancel."
      )
      await saveMessages(user.id, message, reply)
      yield { type: "final", reply }
      return
    }
    const pending = await createPending(user.id, {
      type: "cancel",
      appointmentId: apt.id,
    })
    const reply = composeConfirmCancel(lang, apt.doctorName, apt.start)
    await saveMessages(user.id, message, reply)
    yield {
      type: "final",
      reply,
      needsConfirmation: true,
      pendingId: pending.id,
    }
    return
  }

  // Date resolver
  yield { type: "status", message: "Checking the clinic schedule..." }
  const dateYmd = resolveIntentDate(intent) ?? clinicTodayYmd()
  const timeHhmm = parseTimePhrase(intent.time_phrase)
  const doctorQuery = intent.doctor_query ?? "general"

  if (intent.intent === "ask_slots" || (intent.intent === "book" && !timeHhmm)) {
    const suggested = await suggestSlotsForDoctor(doctorQuery, dateYmd)
    if (!suggested.ok) {
      // Keep doctor/date context so a follow-up time like "15:30" still maps correctly
      if (suggested.doctor) {
        const anchor =
          suggested.alternatives[0]?.start ??
          `${dateYmd}T12:00:00+05:00`
        await createPending(user.id, {
          type: "book",
          doctorId: suggested.doctor.id,
          start: new Date(anchor).toISOString(),
          reason: "__awaiting_slot__",
        })
      }
      const reply = composeUnavailable(
        lang,
        suggested.reason,
        suggested.alternatives
      )
      await saveMessages(user.id, message, reply)
      yield {
        type: "final",
        reply,
        alternatives: suggested.alternatives,
      }
      return
    }
    // Soft pending: doctor + date anchor for slot_choice / time replies
    await createPending(user.id, {
      type: "book",
      doctorId: suggested.doctor.id,
      start: suggested.slots[0].start,
      reason: "__awaiting_slot__",
    })
    const lines = suggested.slots
      .map((s, i) => `${i + 1}) ${s.label}`)
      .join("\n")
    const reply = cleanText(
      lang === "roman_urdu"
        ? `${suggested.doctor.name} ke free slots (${dateYmd}):\n${lines}\n\nKoi time choose karein.`
        : `Free slots with ${suggested.doctor.name} on ${dateYmd}:\n${lines}\n\nReply with a time to book.`
    )
    await saveMessages(user.id, message, reply)
    yield {
      type: "final",
      reply,
      alternatives: suggested.slots,
    }
    return
  }

  if (intent.intent === "slot_choice" && timeHhmm) {
    // Prefer doctor from active pending book, else default
    const dq =
      active?.payload.type === "book"
        ? active.payload.doctorId
        : intent.doctor_query ?? "general"
    const dateHint =
      active?.payload.type === "book"
        ? toKarachiParts(new Date(active.payload.start)).date
        : dateYmd
    const check = await validateSlot(dq, dateHint, timeHhmm)
    if (!check.ok) {
      if (check.doctor) {
        const anchor =
          check.alternatives[0]?.start ??
          `${dateHint}T12:00:00+05:00`
        await createPending(user.id, {
          type: "book",
          doctorId: check.doctor.id,
          start: new Date(anchor).toISOString(),
          reason: "__awaiting_slot__",
        })
      }
      const reply = composeUnavailable(lang, check.reason, check.alternatives)
      await saveMessages(user.id, message, reply)
      yield {
        type: "final",
        reply,
        alternatives: check.alternatives,
      }
      return
    }
    const pending = await createPending(user.id, {
      type: "book",
      doctorId: check.doctor.id,
      start: check.startIso,
      reason: intent.reason ?? undefined,
    })
    const reply = composeConfirmBook(lang, check.doctor.name, check.startIso)
    await saveMessages(user.id, message, reply)
    yield {
      type: "final",
      reply,
      needsConfirmation: true,
      pendingId: pending.id,
    }
    return
  }

  if (intent.intent === "reschedule") {
    const apts = await getAppointmentsForPatient(user.id)
    const apt =
      (intent.appointment_id &&
        apts.find((a) => a.id === intent.appointment_id)) ||
      apts[0]
    if (!apt) {
      const reply = cleanText(
        lang === "roman_urdu"
          ? "Reschedule ke liye koi appointment nahi mili."
          : "No appointment found to reschedule."
      )
      await saveMessages(user.id, message, reply)
      yield { type: "final", reply }
      return
    }

    let targetDate = resolveIntentDate(intent) ?? clinicTodayYmd()
    let targetTime = timeHhmm
    if (intent.keep_same_time || !targetTime) {
      const parts = toKarachiParts(new Date(apt.start))
      targetTime =
        targetTime ??
        `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`
    }

    const check = await validateSlot(
      apt.doctorId,
      targetDate,
      targetTime!,
      apt.id
    )
    if (!check.ok) {
      const reply = composeUnavailable(lang, check.reason, check.alternatives)
      await saveMessages(user.id, message, reply)
      yield {
        type: "final",
        reply,
        alternatives: check.alternatives,
      }
      return
    }

    const pending = await createPending(user.id, {
      type: "reschedule",
      appointmentId: apt.id,
      newStart: check.startIso,
    })
    const reply = composeConfirmReschedule(
      lang,
      apt.start,
      check.startIso,
      check.doctor.name
    )
    await saveMessages(user.id, message, reply)
    yield {
      type: "final",
      reply,
      needsConfirmation: true,
      pendingId: pending.id,
    }
    return
  }

  if (intent.intent === "book" && timeHhmm) {
    const check = await validateSlot(doctorQuery, dateYmd, timeHhmm)
    if (!check.ok) {
      if (check.doctor) {
        const anchor =
          check.alternatives[0]?.start ??
          `${dateYmd}T12:00:00+05:00`
        await createPending(user.id, {
          type: "book",
          doctorId: check.doctor.id,
          start: new Date(anchor).toISOString(),
          reason: "__awaiting_slot__",
        })
      }
      const reply = composeUnavailable(lang, check.reason, check.alternatives)
      await saveMessages(user.id, message, reply)
      yield {
        type: "final",
        reply,
        alternatives: check.alternatives,
      }
      return
    }
    const pending = await createPending(user.id, {
      type: "book",
      doctorId: check.doctor.id,
      start: check.startIso,
      reason: intent.reason ?? undefined,
    })
    const reply = composeConfirmBook(lang, check.doctor.name, check.startIso)
    await saveMessages(user.id, message, reply)
    yield {
      type: "final",
      reply,
      needsConfirmation: true,
      pendingId: pending.id,
    }
    return
  }

  const reply = composeHelp(lang)
  await saveMessages(user.id, message, reply)
  yield { type: "final", reply }
}

/** Confirm by pending id (button path) */
export async function confirmById(user: SessionUser, pendingId: string) {
  const { getPendingById } = await import("./pending")
  const row = await getPendingById(pendingId, user.id)
  if (!row || row.status !== "PENDING") {
    return {
      type: "final" as const,
      reply: "This confirmation expired or was already used. Please ask again.",
    }
  }
  return executePending(user, row.id, row.payload, "en")
}

export async function cancelById(user: SessionUser, pendingId: string) {
  const updated = await markPending(pendingId, user.id, "CANCELLED")
  const reply = composeDenied("en")
  if (updated) await saveMessages(user.id, "(cancel)", reply)
  return { type: "final" as const, reply }
}
