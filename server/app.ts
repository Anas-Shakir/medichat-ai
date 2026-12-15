import { Hono } from "hono"
import { cors } from "hono/cors"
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
  clearPending,
  confirmPending,
} from "./services/clinic"
import { getChatHistory, handleChat } from "./services/chat"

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

app.post("/chat", async (c) => {
  const user = await requireUser(c)
  if (!user) return c.json({ error: "Unauthorized" }, 401)
  if (user.role !== "patient") {
    return c.json({ error: "Chat is for patients." }, 403)
  }
  const body = await c.req.json<{ message?: string; confirm?: boolean; cancel?: boolean }>()

  if (body.confirm) {
    const result = await confirmPending(user.id, user.name)
    if (!result.ok) return c.json({ reply: result.error, needsConfirmation: false })
    return c.json({
      reply: `Done. ${result.message}`,
      needsConfirmation: false,
    })
  }
  if (body.cancel) {
    await clearPending(user.id)
    return c.json({
      reply: "No problem — nothing was changed.",
      needsConfirmation: false,
    })
  }

  const message = body.message?.trim()
  if (!message) return c.json({ error: "Message required." }, 400)

  const result = await handleChat(user, message)
  return c.json(result)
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
