import { config as loadEnv } from "dotenv"
import { resolve } from "node:path"

// Local only — on Vercel, env vars come from the dashboard
if (!process.env.VERCEL) {
  loadEnv({ path: resolve(process.cwd(), ".env.local") })
  loadEnv()
}

function required(name: string, fallback?: string) {
  const value = process.env[name] ?? fallback
  if (!value) throw new Error(`Missing env: ${name}`)
  return value
}

export const config = {
  port: Number(process.env.PORT ?? 3000),
  nodeEnv: process.env.NODE_ENV ?? "development",
  isProd: process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL),
  sessionSecret: required("SESSION_SECRET", "dev-only-insecure-secret"),
  clinicToday: required("CLINIC_TODAY", "2026-12-15"),
  clinicTimezone: required("CLINIC_TIMEZONE", "Asia/Karachi"),
  clinicNowTime: required("CLINIC_NOW_TIME", "09:00"),
  databaseUrl: process.env.DATABASE_URL ?? "",
  databasePoolUrl: process.env.DATABASE_POOL_URL ?? "",
  supabaseUrl: process.env.SUPABASE_URL ?? "",
  groqApiKey: process.env.GROQ_API_KEY ?? "",
  groqApiKeyBackup: process.env.GROQ_API_KEY_BACKUP ?? "",
  groqBaseUrl: process.env.GROQ_BASE_URL ?? "https://api.groq.com/openai/v1",
  groqModel: process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile",
}

/** Fixed clinic "now" for judging (Asia/Karachi). */
export function clinicNow(): Date {
  return new Date(
    `${config.clinicToday}T${config.clinicNowTime}:00+05:00`
  )
}

export function clinicDateLabel(): string {
  return clinicNow().toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: config.clinicTimezone,
  })
}
