export const config = { maxDuration: 30 }

export default function handler() {
  return Response.json({ ok: true, ping: true, t: Date.now() })
}