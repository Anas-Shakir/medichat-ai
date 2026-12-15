import { jwtVerify } from "jose"

export default async function handler(request: Request): Promise<Response> {
  try {
    const cookie = request.headers.get("cookie") || ""
    const match = cookie.match(/(?:^|;\s*)shifa_session=([^;]+)/)
    if (!match) return Response.json({ user: null })

    const secret = process.env.SESSION_SECRET || "dev-only-insecure-secret"
    const { payload } = await jwtVerify(
      match[1],
      new TextEncoder().encode(secret)
    )

    return Response.json({
      user: {
        id: String(payload.id),
        email: String(payload.email),
        name: String(payload.name),
        role: String(payload.role),
      },
    })
  } catch {
    return Response.json({ user: null })
  }
}
