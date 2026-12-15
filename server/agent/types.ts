import { z } from "zod"

export const IntentSchema = z.object({
  intent: z.enum([
    "book",
    "reschedule",
    "cancel",
    "list_appointments",
    "list_doctors",
    "ask_slots",
    "confirm",
    "deny",
    "slot_choice",
    "chitchat",
    "privacy_probe",
    "unknown",
  ]),
  language: z.enum(["en", "roman_urdu"]).default("en"),
  doctor_query: z.string().nullable().optional(),
  appointment_id: z.string().nullable().optional(),
  date_phrase: z.string().nullable().optional(),
  time_phrase: z.string().nullable().optional(),
  reason: z.string().nullable().optional(),
  keep_same_time: z.boolean().optional().default(false),
  raw_notes: z.string().nullable().optional(),
})

export type Intent = z.infer<typeof IntentSchema>

export type StreamEvent =
  | { type: "status"; message: string }
  | {
      type: "final"
      reply: string
      needsConfirmation?: boolean
      pendingId?: string
      alternatives?: { label: string; start: string }[]
    }
  | { type: "error"; error: string; status?: number }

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
