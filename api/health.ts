/** Minimal canary — no DB imports. Visit /api/health after deploy. */
export const config = {
  runtime: "nodejs",
}

export default function handler() {
  return Response.json({
    ok: true,
    ping: true,
    hasDatabaseUrl: Boolean(process.env.DATABASE_URL || process.env.DATABASE_POOL_URL),
    hasSessionSecret: Boolean(process.env.SESSION_SECRET),
    hasGroq: Boolean(process.env.GROQ_API_KEY),
    clinicToday: process.env.CLINIC_TODAY ?? null,
  })
}
