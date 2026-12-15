export default function handler() {
  return Response.json({ ok: true, ping: true, t: Date.now() })
}
