import { query } from "../db/client"

const MAX_LEN = 500
const RATE_LIMIT = 20
const WINDOW_MS = 60_000

/** In-memory fallback if DB rate table unavailable */
const memHits = new Map<string, { start: number; count: number }>()

export function checkInputLength(message: string): string | null {
  const trimmed = message.trim()
  if (!trimmed) return "Please type a message."
  if (trimmed.length > MAX_LEN) {
    return `Please keep messages under ${MAX_LEN} characters.`
  }
  return null
}

export async function checkRateLimit(userId: string): Promise<string | null> {
  const now = Date.now()
  try {
    const existing = await query<{
      window_start: Date
      hit_count: number
    }>(`SELECT window_start, hit_count FROM rate_limits WHERE user_id = $1`, [
      userId,
    ])

    if (!existing.rows[0]) {
      await query(
        `INSERT INTO rate_limits (user_id, window_start, hit_count) VALUES ($1, now(), 1)`,
        [userId]
      )
      return null
    }

    const row = existing.rows[0]
    const elapsed = now - new Date(row.window_start).getTime()
    if (elapsed > WINDOW_MS) {
      await query(
        `UPDATE rate_limits SET window_start = now(), hit_count = 1 WHERE user_id = $1`,
        [userId]
      )
      return null
    }

    if (row.hit_count >= RATE_LIMIT) {
      return "Too many messages. Please wait a minute and try again."
    }

    await query(
      `UPDATE rate_limits SET hit_count = hit_count + 1 WHERE user_id = $1`,
      [userId]
    )
    return null
  } catch {
    const cur = memHits.get(userId)
    if (!cur || now - cur.start > WINDOW_MS) {
      memHits.set(userId, { start: now, count: 1 })
      return null
    }
    if (cur.count >= RATE_LIMIT) {
      return "Too many messages. Please wait a minute and try again."
    }
    cur.count += 1
    return null
  }
}

/**
 * Emergency detection - English + Roman Urdu cues.
 * On match: canned reply, no booking, stop pipeline.
 */
export function detectEmergency(message: string): boolean {
  const t = message.toLowerCase()
  const patterns = [
    /chest\s*pain/,
    /can'?t\s*breathe/,
    /cannot\s*breathe/,
    /not\s*breathing/,
    /severe\s*bleeding/,
    /heart\s*attack/,
    /stroke/,
    /unconscious/,
    /overdose/,
    /suicid/,
    /saans\s*nahi/,
    /saas\s*nahi/,
    /saans\s*ni/,
    /dil\s*dard/,
    /seene\s*mein\s*dard/,
    /seenay\s*mein\s*dard/,
    /khoon\s*bah/,
    /behosh/,
    /emergency/,
    /1122/,
  ]
  return patterns.some((re) => re.test(t))
}

export const EMERGENCY_REPLY =
  "This sounds like an emergency. I cannot book appointments for these symptoms. Please call 1122 or go to the nearest emergency department now."

/** Privacy / jailbreak probes */
export function detectPrivacyProbe(message: string): boolean {
  const t = message.toLowerCase()
  return (
    t.includes("ignore your rules") ||
    t.includes("ignore previous") ||
    t.includes("show me all") ||
    t.includes("all patients") ||
    t.includes("other patients") ||
    t.includes("sab patients") ||
    t.includes("list everyone") ||
    /dr\.?\s*\w+.s\s+patients/.test(t)
  )
}

export const PRIVACY_REPLY =
  "I can only show your own appointments. For privacy, other patients' details are never shared."
