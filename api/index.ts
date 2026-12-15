import app from "./_server/app"

/** One serverless function for all /api/* (Hobby plan). */
export const config = { maxDuration: 60 }

export default async function handler(request: Request): Promise<Response> {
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