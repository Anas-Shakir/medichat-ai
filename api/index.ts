/**
 * Single Vercel serverless entry for all /api/* traffic.
 * vercel.json rewrites /api/:path* -> /api?__path=:path*
 */
export const config = {
  maxDuration: 60,
}

export default async function handler(request: Request): Promise<Response> {
  try {
    const incoming = new URL(request.url)
    const injected = incoming.searchParams.get("__path")

    // Fast health — no DB / app imports (proves routing + env)
    if (injected === "health" || injected === "ping") {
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
        vercel: Boolean(process.env.VERCEL),
      })
    }

    let forwardUrl = request.url
    if (injected !== null) {
      incoming.searchParams.delete("__path")
      const qs = incoming.searchParams.toString()
      forwardUrl = `${incoming.origin}/api/${injected}${qs ? `?${qs}` : ""}`
    }

    const { default: app } = await import("../server/app")
    return await app.fetch(new Request(forwardUrl, request))
  } catch (err) {
    console.error("[api]", err)
    return Response.json(
      {
        error: err instanceof Error ? err.message : String(err),
        hint: "Verify Vercel env: DATABASE_POOL_URL, DATABASE_URL, SESSION_SECRET",
      },
      { status: 500 }
    )
  }
}
