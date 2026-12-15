import app from "../server/app"

/** Shared invoker — static import so Vercel bundles server/** */
export async function invoke(request: Request): Promise<Response> {
  try {
    return await app.fetch(request)
  } catch (err) {
    console.error("[api]", err)
    return Response.json(
      {
        error: err instanceof Error ? err.message : String(err),
        hint: "Check Vercel env: DATABASE_POOL_URL, DATABASE_URL, SESSION_SECRET",
      },
      { status: 500 }
    )
  }
}
