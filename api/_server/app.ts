import { Hono } from "hono"
import { cors } from "hono/cors"
import { stream } from "hono/streaming"
import { clinicDateLabel, config } from "./config"
import {
  clearSessionCookie,
  createSessionToken,
  loginWithPassword,
  requireUser,
  setSessionCookie,
} from "./lib/auth"
import { resetDemoData } from "./db/seed"
import {
  getAllAppointments,
  getAppointmentsForPatient,
  getChangeLogs,
  listDoctors,
} from "./services/clinic"
import { getChatHistory } from "./services/chat"
import {
  cancelById,
  confirmById,
  runChatOrchestrator,
} from "./agent/orchestrator"
import type { StreamEvent } from "./agent/types"

const app = new Hono().basePath("/api")

app.use(
  "*",
  cors({
    origin: (origin) => origin || "*",
    credentials: true,
  })
)

app.get("/health", (c) =>
  c.json({
    ok: true,
    clinicDate: clinicDateLabel(),
    clinicToday: config.clinicToday,
  })
)

app.get("/clinic", (c) =>
  c.json({
    today: config.clinicToday,
    timezone: config.clinicTimezone,
    nowTime: config.clinicNowTime,
    label: clinicDateLabel(),
  })
)

app.post("/auth/login", async (c) => {
  const body = await c.req.json<{ email?: string; password?: string }>()
  if (!body.email || !body.password) {
    return c.json({ error: "Email and password required." }, 400)
  }
  const user = await loginWithPassword(body.email, body.password)
  if (!user) return c.json({ error: "Invalid email or password." }, 401)
  const token = await createSessionToken(user)
  setSessionCookie(c, token)
  return c.json({ user })
})

app.post("/auth/logout", (c) => {
  clearSessionCookie(c)
  return c.json({ ok: true })
})

app.get("/auth/me", async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ user: null })
  return c.json({ user })
})

app.get("/doctors", async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)
  return c.json({ doctors: await listDoctors() })
})

app.get("/appointments/mine", async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)
  if (user.role !== "patient") {
    return c.json({ error: "Patients only." }, 403)
  }
  return c.json({ appointments: await getAppointmentsForPatient(user.id) })
})

app.get("/appointments", async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)
  if (user.role !== "reception" && user.role !== "doctor") {
    return c.json({ error: "Reception only." }, 403)
  }
  const doctorId = c.req.query("doctorId") || undefined
  const date = c.req.query("date") || undefined
  const [appointments, changeLog] = await Promise.all([
    getAllAppointments({ doctorId, date }),
    getChangeLogs(),
  ])
  return c.json({ appointments, changeLog })
})

app.post("/demo/reset", async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)
  if (user.role !== "reception") {
    return c.json({ error: "Reception only." }, 403)
  }
  await resetDemoData()
  return c.json({
    ok: true,
    message: "Demo data restored: 3 seeded bookings, chats cleared.",
  })
})

app.get("/chat/history", async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)
  return c.json({ messages: await getChatHistory(user.id) })
})

/** NDJSON stream: status + final events */
app.post("/chat", async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)
  if (user.role !== "patient") {
    return c.json({ error: "Chat is for patients." }, 403)
  }

  const body = await c.req.json<{ message?: string }>()
  const message = body.message?.trim()
  if (!message) return c.json({ error: "Message required." }, 400)

  c.header("Content-Type", "application/x-ndjson; charset=utf-8")
  c.header("Cache-Control", "no-cache")

  return stream(c, async (s) => {
    const write = async (event: StreamEvent) => {
      await s.write(`${JSON.stringify(event)}\n`)
    }
    try {
      for await (const event of runChatOrchestrator(user, message)) {
        await write(event)
      }
    } catch (err) {
      console.error("[chat]", err)
      await write({
        type: "error",
        error: err instanceof Error ? err.message : "Server error",
        status: 500,
      })
    }
  })
})

app.post("/confirm/:id", async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)
  if (user.role !== "patient") {
    return c.json({ error: "Patients only." }, 403)
  }

  const id = c.req.param("id")
  const body = await c.req.json<{ action?: "confirm" | "cancel" }>().catch(() => ({
    action: "confirm" as const,
  }))

  const action = body.action ?? "confirm"
  const result =
    action === "cancel"
      ? await cancelById(user, id)
      : await confirmById(user, id)

  if (result.type === "error") {
    const code =
      result.status && result.status >= 400 && result.status <= 599
        ? (result.status as 400 | 401 | 403 | 404 | 500)
        : 400
    return c.json({ error: result.error }, code)
  }
  if (result.type !== "final") {
    return c.json({ error: "Unexpected response." }, 500)
  }
  return c.json({
    reply: result.reply,
    needsConfirmation: false,
    alternatives: result.alternatives,
  })
})

app.onError((err, c) => {
  console.error("[api]", err)
  return c.json(
    {
      error: err instanceof Error ? err.message : "Server error",
    },
    500
  )
})

app.notFound((c) =>
  c.json({ error: `Not found: ${c.req.method} ${c.req.path}` }, 404)
)

export default app
