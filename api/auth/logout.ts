export default function handler() {
  const isProd = Boolean(process.env.VERCEL) || process.env.NODE_ENV === "production"
  const cookie = [
    "shifa_session=",
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    isProd ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ")

  return Response.json(
    { ok: true },
    { headers: { "Set-Cookie": cookie } }
  )
}
