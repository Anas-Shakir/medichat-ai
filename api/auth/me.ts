export const config = { maxDuration: 30 }

/** Temporary standalone — proves function runtime works */
export default function handler() {
  return Response.json({
    user: null,
    standalone: true,
    hasDatabaseUrl: Boolean(
      process.env.DATABASE_URL || process.env.DATABASE_POOL_URL
    ),
    hasSessionSecret: Boolean(process.env.SESSION_SECRET),
  })
}
