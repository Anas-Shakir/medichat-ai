import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { getPool, query } from "./client"

function splitSql(sql: string): string[] {
  const withoutLineComments = sql
    .split("\n")
    .map((line) => {
      const trimmed = line.trim()
      if (trimmed.startsWith("--")) return ""
      return line
    })
    .join("\n")

  return withoutLineComments
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
}

export async function applySchema() {
  // Upgrade legacy pending_actions (user_id PK, no status/expiry) if present
  await query(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'pending_actions'
      ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'pending_actions' AND column_name = 'status'
      ) THEN
        DROP TABLE pending_actions CASCADE;
      END IF;
    END $$;
  `)

  const sql = readFileSync(resolve(process.cwd(), "server/db/schema.sql"), "utf8")
  for (const statement of splitSql(sql)) {
    await query(statement)
  }
}

async function main() {
  console.log("Applying schema…")
  await applySchema()
  console.log("Schema OK")
  await getPool().end()
}

const isDirect =
  process.argv[1]?.replace(/\\/g, "/").includes("server/db/migrate")

if (isDirect) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
