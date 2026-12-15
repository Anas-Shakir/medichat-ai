import { Pool, type QueryResultRow } from "pg"
import { config } from "../config"

declare global {
  // eslint-disable-next-line no-var
  var __shifaPool: Pool | undefined
}

function pickConnectionString() {
  // Always prefer pooler on Vercel / when USE_DB_POOLER=1
  const preferPool =
    Boolean(process.env.VERCEL) ||
    process.env.USE_DB_POOLER === "1" ||
    Boolean(config.databasePoolUrl)

  return preferPool
    ? config.databasePoolUrl || config.databaseUrl
    : config.databaseUrl || config.databasePoolUrl
}

function createPool() {
  const connectionString = pickConnectionString()

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL / DATABASE_POOL_URL is not set. Add the Supabase pooler URI in Vercel env."
    )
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
  try {
    return await getPool().query<T>(text, params)
  } catch (err) {
    console.error("[db]", err)
    throw err
  }
}
