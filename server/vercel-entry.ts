import app from "./app"

export const config = { maxDuration: 60 }

/** Web Standard export — required so Vercel passes a real Fetch API Request. */
export default {
  async fetch(request: Request): Promise<Response> {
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
  },
}