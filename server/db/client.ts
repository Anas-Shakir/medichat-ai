import { Pool, type QueryResultRow } from "pg"
import { config } from "../config"

declare global {
  // eslint-disable-next-line no-var
  var __shifaPool: Pool | undefined
}

function createPool() {
  // Prefer pooler when available (works on Vercel + many local networks).
  // Fall back to direct DATABASE_URL.
  const preferPool =
    Boolean(process.env.VERCEL) ||
    process.env.NODE_ENV === "production" ||
    process.env.USE_DB_POOLER === "1" ||
    Boolean(config.databasePoolUrl)

  const connectionString = preferPool
    ? config.databasePoolUrl || config.databaseUrl
    : config.databaseUrl || config.databasePoolUrl

  if (!connectionString) {
    throw new Error("DATABASE_URL (or DATABASE_POOL_URL) is not set")
  }

  return new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    max: 3,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 20_000,
  })
}

export function getPool() {
  if (!globalThis.__shifaPool) {
    globalThis.__shifaPool = createPool()
  }
  return globalThis.__shifaPool
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
) {
  return getPool().query<T>(text, params)
}
