/** Shared invoker for all /api/* serverless files */
export async function invoke(request: Request): Promise<Response> {
  try {
    const { default: app } = await import("../server/app")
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
