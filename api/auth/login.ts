import bcrypt from "bcryptjs"
import { SignJWT } from "jose"
import postgres from "postgres"

export default async function handler(request: Request): Promise<Response> {
  try {
    if (request.method !== "POST") {
      return Response.json({ error: "Method not allowed" }, { status: 405 })
    }

    const body = (await request.json()) as { email?: string; password?: string }
    if (!body.email || !body.password) {
      return Response.json({ error: "Email and password required." }, { status: 400 })
    }

    const connectionString =
      process.env.DATABASE_POOL_URL || process.env.DATABASE_URL
    if (!connectionString) {
      return Response.json(
        { error: "DATABASE_POOL_URL / DATABASE_URL missing on Vercel" },
        { status: 500 }
      )
    }

    const sql = postgres(connectionString, {
      ssl: "require",
      max: 1,
      idle_timeout: 5,
      connect_timeout: 15,
    })

    try {
      const rows = await sql<
        {
          id: string
          email: string
          name: string
          role: string
          password_hash: string
        }[]
      >`select id, email, name, role, password_hash
        from users
        where lower(email) = lower(${body.email.trim()})
        limit 1`

      const row = rows[0]
      if (!row) {
        return Response.json({ error: "Invalid email or password." }, { status: 401 })
      }

      const ok = await bcrypt.compare(body.password, row.password_hash)
      if (!ok) {
        return Response.json({ error: "Invalid email or password." }, { status: 401 })
      }

      const secret = process.env.SESSION_SECRET || "dev-only-insecure-secret"
      const token = await new SignJWT({
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
      })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("7d")
        .sign(new TextEncoder().encode(secret))

      const isProd = Boolean(process.env.VERCEL) || process.env.NODE_ENV === "production"
      const cookie = [
        `shifa_session=${token}`,
        "Path=/",
        "HttpOnly",
        "SameSite=Lax",
        `Max-Age=${60 * 60 * 24 * 7}`,
        isProd ? "Secure" : "",
      ]
        .filter(Boolean)
        .join("; ")

      return Response.json(
        {
          user: {
            id: row.id,
            email: row.email,
            name: row.name,
            role: row.role,
          },
        },
        {
          headers: { "Set-Cookie": cookie },
        }
      )
    } finally {
      await sql.end({ timeout: 5 })
    }
  } catch (err) {
    console.error("[login]", err)
    return Response.json(
      {
        error: err instanceof Error ? err.message : String(err),
        where: "api/auth/login",
      },
      { status: 500 }
    )
  }
}
