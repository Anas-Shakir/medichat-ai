export const config = {
  maxDuration: 60,
}

export default async function handler(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url)
    const injected = url.searchParams.get("__path")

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
      })
    }

    let forwardUrl = request.url
    if (injected !== null) {
      url.searchParams.delete("__path")
      const qs = url.searchParams.toString()
      forwardUrl = `${url.origin}/api/${injected}${qs ? `?${qs}` : ""}`
    }

    const { default: app } = await import("../server/app")
    return await app.fetch(new Request(forwardUrl, request))
  } catch (err) {
    console.error("[api/handler]", err)
    return Response.json(
      {
        error: err instanceof Error ? err.message : String(err),
        hint: "Set DATABASE_POOL_URL + SESSION_SECRET in Vercel env",
      },
      { status: 500 }
    )
  }
}
