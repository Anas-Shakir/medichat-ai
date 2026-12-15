import OpenAI from "openai"
import { aiRotationPairs, clinicDateLabel, clinicNow, config } from "../config"
import { toKarachiParts } from "../lib/dates"
import { IntentSchema, type Intent } from "./types"

function extractJson(text: string): unknown {
  const trimmed = text.trim()
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const raw = fence ? fence[1].trim() : trimmed
  const start = raw.indexOf("{")
  const end = raw.lastIndexOf("}")
  if (start >= 0 && end > start) {
    return JSON.parse(raw.slice(start, end + 1))
  }
  return JSON.parse(raw)
}

async function llmParseIntent(message: string): Promise<Intent | null> {
  const pairs = aiRotationPairs()
  if (!pairs.length) return null

  const system = `You are an intent parser for ShifaCare clinic booking.
Clinic today: ${clinicDateLabel()} (${toKarachiParts(clinicNow()).date}).
Return ONLY a JSON object matching this shape (no markdown, no prose):
{
  "intent": "book|reschedule|cancel|list_appointments|list_doctors|ask_slots|confirm|deny|slot_choice|chitchat|privacy_probe|unknown",
  "language": "en|roman_urdu",
  "doctor_query": string|null,
  "appointment_id": string|null,
  "date_phrase": string|null,
  "time_phrase": string|null,
  "reason": string|null,
  "keep_same_time": boolean,
  "raw_notes": string|null
}
Rules:
- "parson" / day after tomorrow => date_phrase "day after tomorrow"
- "kal" => "tomorrow"
- dentist / GP / paediatrician map into doctor_query
- yes/han/confirm/theek hai => confirm
- no/nahi/cancel leave it => deny
- picking a clock time like 11:30 with offered slots => slot_choice + time_phrase
- Never invent appointment_id unless user quoted one`

  for (const { key, model } of pairs) {
    try {
      const openai = new OpenAI({ apiKey: key, baseURL: config.groqBaseUrl })
      const completion = await openai.chat.completions.create({
        model,
        temperature: 0,
        messages: [
          { role: "system", content: system },
          { role: "user", content: message },
        ],
        response_format: { type: "json_object" },
      })
      const content = completion.choices[0]?.message?.content
      if (!content) continue
      const parsed = IntentSchema.safeParse(extractJson(content))
      if (parsed.success) return parsed.data
    } catch (err) {
      console.warn("[intent] LLM parse failed", model, err)
      continue
    }
  }
  return null
}

/** Rule-based fallback when LLM fails twice */
export function ruleBasedIntent(message: string): Intent {
  const t = message.toLowerCase().trim()
  const language = /parson|kal|haan|nahi|kar\s*do|book\s*kar|appointment\s*kar/.test(
    t
  )
    ? "roman_urdu"
    : "en"

  if (/^(yes|y|haan|han|confirm|theek|ok|okay)\b/.test(t)) {
    return IntentSchema.parse({
      intent: "confirm",
      language,
      keep_same_time: false,
    })
  }
  if (
    /^(no|n|nahi|cancel|leave it|mat)\b/.test(t) ||
    t.includes("leave it")
  ) {
    return IntentSchema.parse({
      intent: "deny",
      language,
      keep_same_time: false,
    })
  }

  const timeMatch = t.match(/\b([01]?\d|2[0-3])([:.]([0-5]\d))?\s*(am|pm)?\b/)
  if (timeMatch && (t.includes("fine") || t.includes("book") || t.length < 12)) {
    return IntentSchema.parse({
      intent: "slot_choice",
      language,
      time_phrase: timeMatch[0],
      keep_same_time: false,
    })
  }

  let doctor_query: string | null = null
  if (t.includes("dentist") || t.includes("kashif")) doctor_query = "dentist"
  else if (t.includes("paed") || t.includes("child") || t.includes("amna"))
    doctor_query = "paediatrician"
  else if (t.includes("nadia") || t.includes("gp") || t.includes("general"))
    doctor_query = "general"

  let date_phrase: string | null = null
  if (t.includes("parson") || t.includes("day after tomorrow"))
    date_phrase = "day after tomorrow"
  else if (t.includes("tomorrow") || /\bkal\b/.test(t)) date_phrase = "tomorrow"
  else if (t.includes("today") || /\baaj\b/.test(t)) date_phrase = "today"
  else {
    for (const d of [
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
      "sunday",
    ]) {
      if (t.includes(d)) {
        date_phrase = t.includes("next") ? `next ${d}` : d
        break
      }
    }
  }

  const keep_same_time =
    t.includes("same time") || t.includes("usi time") || t.includes("wahi time")

  if (
    t.includes("move") ||
    t.includes("reschedule") ||
    t.includes("shift") ||
    t.includes("badal")
  ) {
    return IntentSchema.parse({
      intent: "reschedule",
      language,
      doctor_query,
      date_phrase,
      time_phrase: timeMatch?.[0] ?? null,
      keep_same_time,
    })
  }

  if (t.includes("cancel") || t.includes("cancel kar")) {
    return IntentSchema.parse({
      intent: "cancel",
      language,
      keep_same_time: false,
    })
  }

  if (
    t.includes("my appointment") ||
    t.includes("mere appointment") ||
    t.includes("what do i have")
  ) {
    return IntentSchema.parse({
      intent: "list_appointments",
      language,
      keep_same_time: false,
    })
  }

  if (t.includes("doctor") && (t.includes("list") || t.includes("who"))) {
    return IntentSchema.parse({
      intent: "list_doctors",
      language,
      keep_same_time: false,
    })
  }

  if (t.includes("book") || t.includes("appointment") || t.includes("slot")) {
    return IntentSchema.parse({
      intent: doctor_query || date_phrase ? "book" : "ask_slots",
      language,
      doctor_query,
      date_phrase,
      time_phrase: timeMatch?.[0] ?? null,
      keep_same_time: false,
    })
  }

  return IntentSchema.parse({
    intent: "unknown",
    language,
    keep_same_time: false,
    raw_notes: message,
  })
}

/** Up to 2 LLM attempts, then rule fallback */
export async function parseIntent(message: string): Promise<Intent> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const parsed = await llmParseIntent(message)
    if (parsed) return parsed
  }
  return ruleBasedIntent(message)
}
