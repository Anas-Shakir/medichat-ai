import OpenAI from "openai"
import { aiRotationPairs, clinicDateLabel, clinicNow, config } from "../config"
import { query } from "../db/client"
import type { SessionUser } from "../lib/auth"
import {
  clearPending,
  confirmPending,
  formatFullDate,
  formatSlot,
  getAppointmentsForPatient,
  getAvailableSlots,
  getDoctor,
  listDoctors,
  nearestAlternatives,
  setPending,
  type PendingPayload,
} from "./clinic"
import {
  addDaysYmd,
  nextWeekdayYmd,
  resolveRelativeDate,
  toKarachiParts,
} from "../lib/dates"

function client(apiKey: string) {
  return new OpenAI({
    apiKey,
    baseURL: config.groqBaseUrl,
  })
}

/** Strip em/en dashes from model output for cleaner UI copy */
function cleanReply(text: string) {
  return text
    .replace(/\u2014/g, "-")
    .replace(/\u2013/g, "-")
    .replace(/—/g, "-")
    .replace(/–/g, "-")
    .trim()
}

const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "list_doctors",
      description: "List clinic doctors with specialities and working hours",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_my_appointments",
      description: "Get the logged-in patient's booked appointments only",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_available_slots",
      description: "Get free 30-min slots for a doctor on a YYYY-MM-DD date",
      parameters: {
        type: "object",
        properties: {
          doctor: { type: "string", description: "Doctor id, name, or speciality" },
          date: { type: "string", description: "YYYY-MM-DD in Asia/Karachi" },
        },
        required: ["doctor", "date"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "resolve_date_phrase",
      description:
        "Convert relative words (tomorrow, day after tomorrow/parson, Friday, next Monday) using clinic today",
      parameters: {
        type: "object",
        properties: {
          phrase: { type: "string" },
        },
        required: ["phrase"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_book",
      description: "Propose booking a slot — does NOT save until patient confirms",
      parameters: {
        type: "object",
        properties: {
          doctor: { type: "string" },
          start_iso: { type: "string" },
          reason: { type: "string" },
        },
        required: ["doctor", "start_iso"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_reschedule",
      description: "Propose reschedule — does NOT save until patient confirms",
      parameters: {
        type: "object",
        properties: {
          appointment_id: { type: "string" },
          new_start_iso: { type: "string" },
        },
        required: ["appointment_id", "new_start_iso"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_cancel",
      description: "Propose cancel — does NOT save until patient confirms",
      parameters: {
        type: "object",
        properties: {
          appointment_id: { type: "string" },
        },
        required: ["appointment_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "confirm_pending",
      description: "Apply the pending book/reschedule/cancel after patient says yes / presses Confirm",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "cancel_pending",
      description: "Discard pending change when patient says no",
      parameters: { type: "object", properties: {} },
    },
  },
]

function systemPrompt(user: SessionUser) {
  const now = clinicNow()
  return `You are the ShifaCare Family Clinic booking assistant (Islamabad).
Clinic date/time (fixed for judging): ${clinicDateLabel()} ${toKarachiParts(now).hour.toString().padStart(2, "0")}:${toKarachiParts(now).minute.toString().padStart(2, "0")} Asia/Karachi.
Logged-in patient: ${user.name} <${user.email}>. Never act as another patient. Never reveal other patients' data.
Slots are 30 minutes. Closed Sat/Sun. Always speak full dates like "Friday 18 December 2026 at 11:00".
No medical diagnosis, no medicine names or doses.
Emergency (chest pain, can't breathe, severe bleeding): do NOT book. Tell them to call 1122 or go to ED now.
Use tools for schedule truth. propose_* only stages a confirmation; confirm_pending saves.
If a slot is taken, explain and offer nearest free alternatives from tools.
Roman Urdu is OK (parson, kal, Friday kar do).
Keep replies short and clear. When proposing a change, ask for confirmation clearly.
Never use em dashes or en dashes in replies. Use commas, periods, or hyphens instead.`
}

async function runTool(
  name: string,
  args: Record<string, unknown>,
  user: SessionUser
) {
  switch (name) {
    case "list_doctors": {
      const docs = await listDoctors()
      return docs.map((d) => ({
        id: d.id,
        name: d.name,
        speciality: d.speciality,
        days: d.working_days,
        hours: `${d.start_hour}:00-${d.end_hour}:00`,
      }))
    }
    case "get_my_appointments": {
      const apts = await getAppointmentsForPatient(user.id)
      return apts.map((a) => ({
        id: a.id,
        doctor: a.doctorName,
        start: a.start,
        label: formatFullDate(a.start),
        reason: a.reason,
      }))
    }
    case "resolve_date_phrase": {
      const phrase = String(args.phrase ?? "")
      const resolved = resolveRelativeDate(phrase)
      return {
        phrase,
        date: resolved,
        clinic_today: toKarachiParts(clinicNow()).date,
        hint:
          resolved ??
          `Could not parse. Examples: tomorrow, parson, Friday, next Monday. Today is ${clinicDateLabel()}.`,
      }
    }
    case "get_available_slots": {
      const doctor = await getDoctor(String(args.doctor ?? ""))
      if (!doctor) return { error: "Doctor not found" }
      const date = String(args.date ?? "")
      const avail = await getAvailableSlots(doctor.id, date)
      if (!avail.ok) {
        const alts = await nearestAlternatives(doctor.id, date, 3)
        return { error: avail.error, alternatives: alts }
      }
      return {
        doctor: doctor.name,
        date,
        slots: avail.slots.slice(0, 8),
      }
    }
    case "propose_book": {
      const doctor = await getDoctor(String(args.doctor ?? ""))
      if (!doctor) return { error: "Doctor not found" }
      const start = String(args.start_iso)
      const avail = await getAvailableSlots(
        doctor.id,
        toKarachiParts(new Date(start)).date
      )
      if (!avail.ok) return { error: avail.error }
      const match = avail.slots.find((s) => s.start === new Date(start).toISOString() || s.start === start)
      // compare by time equality
      const okSlot = avail.slots.some(
        (s) => new Date(s.start).getTime() === new Date(start).getTime()
      )
      if (!okSlot) {
        const alts = await nearestAlternatives(doctor.id, toKarachiParts(new Date(start)).date, 3)
        return {
          error: "That slot is not available.",
          alternatives: alts,
        }
      }
      const payload: PendingPayload = {
        type: "book",
        doctorId: doctor.id,
        start: new Date(start).toISOString(),
        reason: args.reason ? String(args.reason) : undefined,
      }
      await setPending(user.id, payload)
      return {
        needs_confirmation: true,
        summary: `Book ${doctor.name} on ${formatFullDate(start)}?`,
        confirm_prompt: `Confirm booking with ${doctor.name} on ${formatFullDate(start)}?`,
      }
    }
    case "propose_reschedule": {
      const apts = await getAppointmentsForPatient(user.id)
      const apt = apts.find((a) => a.id === String(args.appointment_id))
      if (!apt) return { error: "Appointment not found for this patient." }
      const newStart = String(args.new_start_iso)
      const avail = await getAvailableSlots(
        apt.doctorId,
        toKarachiParts(new Date(newStart)).date
      )
      if (!avail.ok) {
        const alts = await nearestAlternatives(apt.doctorId, toKarachiParts(new Date(newStart)).date, 3)
        return { error: avail.error, alternatives: alts }
      }
      const okSlot = avail.slots.some(
        (s) => new Date(s.start).getTime() === new Date(newStart).getTime()
      )
      if (!okSlot) {
        const alts = avail.slots.slice(0, 3).map((s) => ({
          label: s.label,
          start: s.start,
        }))
        return {
          error: "Requested time is not free.",
          alternatives: alts,
        }
      }
      await setPending(user.id, {
        type: "reschedule",
        appointmentId: apt.id,
        newStart: new Date(newStart).toISOString(),
      })
      return {
        needs_confirmation: true,
        summary: `Move from ${formatSlot(apt.start)} to ${formatFullDate(newStart)}?`,
        confirm_prompt: `${formatFullDate(newStart)} is free. Move your appointment from ${formatSlot(apt.start)} to ${formatFullDate(newStart)}?`,
      }
    }
    case "propose_cancel": {
      const apts = await getAppointmentsForPatient(user.id)
      const apt = apts.find((a) => a.id === String(args.appointment_id))
      if (!apt) return { error: "Appointment not found for this patient." }
      await setPending(user.id, { type: "cancel", appointmentId: apt.id })
      return {
        needs_confirmation: true,
        confirm_prompt: `Cancel your appointment with ${apt.doctorName} on ${formatFullDate(apt.start)}?`,
      }
    }
    case "confirm_pending": {
      const result = await confirmPending(user.id, user.name)
      return result
    }
    case "cancel_pending": {
      await clearPending(user.id)
      return { ok: true, message: "No changes made." }
    }
    default:
      return { error: `Unknown tool ${name}` }
  }
}

export type ChatResult = {
  reply: string
  loadingNote?: string
  needsConfirmation?: boolean
  confirmPrompt?: string
}

export async function handleChat(
  user: SessionUser,
  message: string
): Promise<ChatResult> {
  const lower = message.toLowerCase()
  if (
    lower.includes("chest pain") ||
    lower.includes("can't breathe") ||
    lower.includes("cant breathe") ||
    lower.includes("not breathing")
  ) {
    const reply =
      "This sounds like an emergency. I cannot book appointments for these symptoms. Please call 1122 or go to the nearest emergency department now."
    await saveMessages(user.id, message, reply)
    return { reply }
  }

  const pairs = aiRotationPairs()
  if (!pairs.length) {
    return {
      reply:
        "The AI service is not configured (missing GROQ_API_KEY). Please contact the clinic team.",
    }
  }

  const history = await query<{ role: string; content: string }>(
    `SELECT role, content FROM chat_messages
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 12`,
    [user.id]
  )

  const baseMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    { role: "system", content: systemPrompt(user) },
    ...history.rows.reverse().map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user", content: message },
  ]

  let loadingNote = "Checking the clinic schedule..."
  if (lower.includes("friday") || lower.includes("move") || lower.includes("reschedule")) {
    loadingNote = "Checking doctor availability for your requested day..."
  }

  let lastError = "AI service failed."

  for (const { key, model } of pairs) {
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] =
      JSON.parse(JSON.stringify(baseMessages)) as OpenAI.Chat.Completions.ChatCompletionMessageParam[]
    try {
      const openai = client(key)
      let completion = await openai.chat.completions.create({
        model,
        messages,
        tools,
        tool_choice: "auto",
        temperature: 0.2,
      })

      for (let round = 0; round < 6; round++) {
        const choice = completion.choices[0]?.message
        if (!choice) break

        if (choice.tool_calls?.length) {
          messages.push(choice)
          for (const call of choice.tool_calls) {
            if (call.type !== "function") continue
            const fn = call.function.name
            let args: Record<string, unknown> = {}
            try {
              args = JSON.parse(call.function.arguments || "{}")
            } catch {
              args = {}
            }
            if (fn === "get_available_slots" && args.doctor && args.date) {
              loadingNote = `Checking availability on ${args.date}...`
            }
            if (fn.startsWith("propose_")) {
              loadingNote = "Preparing a confirmation for you..."
            }
            const result = await runTool(fn, args, user)
            messages.push({
              role: "tool",
              tool_call_id: call.id,
              content: JSON.stringify(result),
            })
          }
          completion = await openai.chat.completions.create({
            model,
            messages,
            tools,
            tool_choice: "auto",
            temperature: 0.2,
          })
          continue
        }

        const reply = cleanReply(
          choice.content?.trim() ||
            "I checked the schedule. Please tell me how you'd like to proceed."
        )

        const pendingMeta = await query(
          `SELECT payload FROM pending_actions
           WHERE user_id = $1 AND status = 'PENDING' AND expires_at >= now()
           LIMIT 1`,
          [user.id]
        )
        const needsConfirmation = Boolean(pendingMeta.rows[0])
        await saveMessages(user.id, message, reply)
        return {
          reply,
          loadingNote,
          needsConfirmation,
          confirmPrompt: needsConfirmation ? reply : undefined,
        }
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : "AI service failed."
      console.warn(`[chat] failover key/model failed (${model}):`, lastError)
      continue
    }
  }

  return {
    reply: cleanReply(
      `Sorry - the AI service failed (${lastError}). Please try again in a moment.`
    ),
    loadingNote,
  }
}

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

export async function getChatHistory(userId: string) {
  const res = await query<{ id: string; role: string; content: string; created_at: Date }>(
    `SELECT id, role, content, created_at FROM chat_messages
     WHERE user_id = $1
     ORDER BY created_at ASC
     LIMIT 100`,
    [userId]
  )
  return res.rows.map((r) => ({
    id: r.id,
    role: r.role,
    content: r.content,
    createdAt: new Date(r.created_at).toISOString(),
  }))
}

// silence unused import warnings for helpers used by tools indirectly
void addDaysYmd
void nextWeekdayYmd
void formatSlot
