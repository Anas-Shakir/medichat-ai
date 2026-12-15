export const config = { maxDuration: 30 }

export default function handler() {
  return Response.json({
    ok: true,
    ping: true,
    hasDatabaseUrl: Boolean(
      process.env.DATABASE_URL || process.env.DATABASE_POOL_URL
    ),
    hasPoolUrl: Boolean(process.env.DATABASE_POOL_URL),
    hasSessionSecret: Boolean(process.env.SESSION_SECRET),
    hasGroq: Boolean(process.env.GROQ_API_KEY),
    clinicToday: process.env.CLINIC_TODAY ?? null,
  })
}
