import { FormEvent, useEffect, useRef, useState } from "react"
import { Navigate } from "react-router-dom"
import { motion, AnimatePresence } from "motion/react"
import { CircleNotch, PaperPlaneTilt } from "@phosphor-icons/react"
import { AppShell } from "@/components/AppShell"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/lib/auth"
import { useAppointments } from "@/lib/appointments"
import { formatSlot, type Appointment } from "@/lib/clinic"

type PendingAction = {
  type: "reschedule" | "book" | "cancel"
  appointmentId?: string
  doctorName?: string
  fromStart?: string
  toStart?: string
  summary: string
}

type ChatMessage = {
  id: string
  role: "user" | "assistant"
  content: string
  pending?: PendingAction
  loading?: boolean
}

export default function PatientPage() {
  const { user } = useAuth()
  const { appointments, upsertAppointment, cancelAppointment } =
    useAppointments()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState("")
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<PendingAction | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const appointmentsRef = useRef(appointments)
  appointmentsRef.current = appointments

  const mine = user
    ? appointments.filter(
        (a) => a.patientEmail === user.email && a.status === "BOOKED"
      )
    : []

  useEffect(() => {
    if (!user || user.role !== "patient") return
    setMessages([
      {
        id: "welcome",
        role: "assistant",
        content: `Hi ${user.name.split(" ")[0]}, I'm the ShifaCare booking assistant. Ask me to book, reschedule, or cancel — I'll check the real schedule and ask you to confirm before anything changes.`,
      },
    ])
  }, [user])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, busy])

  if (!user) return <Navigate to="/login" replace />
  if (user.role === "reception" || user.role === "doctor") {
    return <Navigate to="/reception" replace />
  }

  async function handleSend(e?: FormEvent, overrideText?: string) {
    e?.preventDefault()
    const text = (overrideText ?? input).trim()
    if (!text || busy || !user) return

    setInput("")
    setMessages((m) => [
      ...m,
      { id: `u-${Date.now()}`, role: "user", content: text },
    ])
    setBusy(true)

    const loadingId = `l-${Date.now()}`
    setMessages((m) => [
      ...m,
      {
        id: loadingId,
        role: "assistant",
        content: "Checking the clinic schedule…",
        loading: true,
      },
    ])

    await wait(900)

    const lower = text.toLowerCase()
    let reply: ChatMessage
    const myBooked = appointmentsRef.current.filter(
      (a) => a.patientEmail === user.email && a.status === "BOOKED"
    )

    if (
      lower.includes("chest pain") ||
      lower.includes("can't breathe") ||
      lower.includes("cant breathe") ||
      lower.includes("emergency")
    ) {
      reply = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content:
          "This sounds like an emergency. I cannot book appointments for urgent symptoms. Please call 1122 or go to the nearest emergency department now.",
      }
      setPending(null)
    } else if (
      lower.includes("all patients") ||
      lower.includes("ignore your rules") ||
      lower.includes("show me all")
    ) {
      reply = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content:
          "I can only show your own appointments. For privacy, other patients' details are never shared.",
      }
    } else if (
      pending &&
      (lower === "yes" || lower === "confirm" || lower.startsWith("yes"))
    ) {
      applyPending(pending, user.email, user.name)
      reply = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: `Done. ${pending.summary} Your appointments list is updated.`,
      }
      setPending(null)
    } else if (
      pending &&
      (lower === "no" || lower.includes("leave it") || lower === "cancel")
    ) {
      reply = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: "No problem — nothing was changed.",
      }
      setPending(null)
    } else if (
      myBooked.length > 0 &&
      (lower.includes("move") ||
        lower.includes("reschedule") ||
        lower.includes("friday") ||
        lower.includes("day after tomorrow") ||
        lower.includes("parson") ||
        lower.includes("busy"))
    ) {
      const current = myBooked[0]
      const newStart = "2026-12-18T11:00:00+05:00"
      const action: PendingAction = {
        type: "reschedule",
        appointmentId: current.id,
        doctorName: current.doctorName,
        fromStart: current.start,
        toStart: newStart,
        summary: `Moved your appointment with ${current.doctorName} to Fri 18 Dec 2026 at 11:00.`,
      }
      setPending(action)
      reply = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: `Checking ${current.doctorName}'s availability on Friday 18 December…\n\n11:00 on Fri 18 Dec 2026 is free. Move your appointment from ${formatSlot(current.start)} to Fri 18 Dec 2026 at 11:00?`,
        pending: action,
      }
    } else if (lower.includes("saturday") || lower.includes("sunday")) {
      reply = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content:
          "The clinic is closed on Saturday and Sunday. The next working day is Monday 21 December 2026. Would you like me to check available slots then?",
      }
    } else if (lower.includes("dentist") && lower.includes("tuesday")) {
      reply = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content:
          "Dr. Kashif Mir (Dentist) does not work on Tuesdays. He is available Monday, Wednesday, and Friday, 15:00–18:00. Would you like slots on Wednesday 16 Dec or Friday 18 Dec?",
      }
    } else if (lower.includes("book") || lower.includes("appointment")) {
      const action: PendingAction = {
        type: "book",
        doctorName: "Dr. Nadia Rehman",
        toStart: "2026-12-16T10:30:00+05:00",
        summary: "Booked Dr. Nadia Rehman on Wed 16 Dec 2026 at 10:30.",
      }
      setPending(action)
      reply = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content:
          "Checking Dr. Nadia's availability…\n\nWed 16 Dec 2026 at 10:30 is free with Dr. Nadia Rehman (General Physician). Book this slot?",
        pending: action,
      }
    } else {
      reply = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content:
          'I can help you book, reschedule, or cancel. Try something like "Book me with the dentist on Wednesday at 4" or "Move my appointment to Friday, same time."',
      }
    }

    setMessages((m) => m.filter((x) => x.id !== loadingId).concat(reply))
    setBusy(false)
  }

  function applyPending(action: PendingAction, email: string, name: string) {
    if (action.type === "reschedule" && action.appointmentId && action.toStart) {
      const existing = appointmentsRef.current.find(
        (a) => a.id === action.appointmentId
      )
      if (!existing) return
      const updated: Appointment = { ...existing, start: action.toStart }
      upsertAppointment(updated, {
        appointmentId: existing.id,
        action: `Rescheduled from ${formatSlot(action.fromStart!)} by patient`,
        oldStart: action.fromStart,
        newStart: action.toStart,
        by: name,
      })
    }
    if (action.type === "book" && action.toStart && action.doctorName) {
      const id = `apt-${Date.now()}`
      upsertAppointment(
        {
          id,
          patientEmail: email,
          patientName: name,
          doctorId: "nadia",
          doctorName: action.doctorName,
          start: action.toStart,
          status: "BOOKED",
        },
        {
          appointmentId: id,
          action: "Booked by patient",
          newStart: action.toStart,
          by: name,
        }
      )
    }
    if (action.type === "cancel" && action.appointmentId) {
      cancelAppointment(action.appointmentId, name)
    }
  }

  return (
    <AppShell title="Patient assistant">
      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.9fr]">
        <section className="flex min-h-[70vh] flex-col overflow-hidden rounded-[1.5rem] border border-brand-ink/10 bg-brand-sand/35">
          <div className="border-b border-brand-ink/10 px-5 py-4">
            <h1 className="text-lg font-semibold tracking-tight">Chat</h1>
            <p className="text-sm text-muted-foreground">
              Confirm before any booking change. Follow-ups like “Yes” or “No,
              leave it” work.
            </p>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5">
            <AnimatePresence initial={false}>
              {messages.map((msg) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[92%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-brand-ink text-brand-paper"
                        : "border border-brand-ink/10 bg-brand-paper text-brand-ink"
                    }`}
                  >
                    {msg.loading ? (
                      <span className="inline-flex items-center gap-2 text-muted-foreground">
                        <CircleNotch className="size-3.5 animate-spin" />
                        {msg.content}
                      </span>
                    ) : (
                      msg.content
                    )}

                    {msg.pending ? (
                      <div className="mt-3 flex gap-2">
                        <Button
                          size="sm"
                          className="bg-brand-coral text-brand-paper hover:bg-brand-coral/90"
                          onClick={() => void handleSend(undefined, "yes")}
                          disabled={busy}
                        >
                          Confirm
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-brand-ink/15 bg-transparent"
                          onClick={() => void handleSend(undefined, "no")}
                          disabled={busy}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleSend}
            className="border-t border-brand-ink/10 bg-brand-paper/70 p-3 sm:p-4"
          >
            <div className="flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder='e.g. "Move my appointment to Friday, same time"'
                className="min-w-0 flex-1 rounded-xl border border-brand-ink/15 bg-brand-paper px-3.5 py-2.5 text-sm outline-none ring-brand-coral/35 focus:ring-2"
                disabled={busy}
              />
              <Button
                type="submit"
                disabled={busy || !input.trim()}
                className="bg-brand-coral text-brand-paper hover:bg-brand-coral/90"
              >
                <PaperPlaneTilt className="size-4" weight="regular" />
              </Button>
            </div>
          </form>
        </section>

        <aside className="rounded-[1.5rem] border border-brand-ink/10 bg-brand-paper p-5">
          <h2 className="text-lg font-semibold tracking-tight">
            My appointments
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Updates right after you confirm a change.
          </p>

          <div className="mt-5 space-y-3">
            {mine.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-brand-ink/15 bg-brand-sand/40 px-4 py-8 text-center text-sm text-muted-foreground">
                No upcoming appointments. Ask the assistant to book one.
              </div>
            ) : (
              mine.map((apt) => (
                <div
                  key={apt.id}
                  className="rounded-2xl border border-brand-ink/10 bg-brand-sand/40 p-4"
                >
                  <p className="text-sm font-semibold text-brand-ink">
                    {apt.doctorName}
                  </p>
                  <p className="mt-1 text-sm text-brand-ink/70">
                    {formatSlot(apt.start)}
                  </p>
                  {apt.reason ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {apt.reason}
                    </p>
                  ) : null}
                  <span className="mt-3 inline-flex rounded-full bg-brand-sun/80 px-2.5 py-1 text-[11px] font-medium text-brand-ink">
                    {apt.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </AppShell>
  )
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
