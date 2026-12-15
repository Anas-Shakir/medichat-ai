export const config = {
  runtime: "nodejs",
  maxDuration: 60,
}

/**
 * Catch-all /api/* handler for Vite + Vercel.
 * Dynamic import so module errors return JSON instead of FUNCTION_INVOCATION_FAILED.
 */
export default async function handler(request: Request): Promise<Response> {
  try {
    const { default: app } = await import("../server/app")
    return await app.fetch(request)
  } catch (err) {
    console.error("[api/[...route]]", err)
    const message = err instanceof Error ? err.message : String(err)
    const stack = err instanceof Error ? err.stack : undefined
    return Response.json(
      {
        error: message,
        stack: process.env.VERCEL_ENV === "production" ? undefined : stack,
        hint: "Check Vercel env vars: DATABASE_POOL_URL (or DATABASE_URL), SESSION_SECRET, GROQ_API_KEY",
      },
      { status: 500 }
    )
  }
}
