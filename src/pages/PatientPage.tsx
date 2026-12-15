import { FormEvent, useEffect, useRef, useState } from "react"
import { Navigate } from "react-router-dom"
import { motion, AnimatePresence } from "motion/react"
import { CircleNotch, PaperPlaneTilt } from "@phosphor-icons/react"
import { AppShell } from "@/components/AppShell"
import { TypewriterText } from "@/components/TypewriterText"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/lib/auth"
import { useAppointments } from "@/lib/appointments"
import { api, streamChat } from "@/lib/api"
import { formatSlot } from "@/lib/clinic"

type ChatMessage = {
  id: string
  role: "user" | "assistant"
  content: string
  loading?: boolean
  needsConfirmation?: boolean
  pendingId?: string
  /** Animate with typewriter (new assistant replies only) */
  animate?: boolean
}

function stripDashes(text: string) {
  return text.replace(/\u2014|\u2013|—|–/g, "-")
}

function TypewriterMessage({
  text,
  instant,
  needsConfirmation,
  busy,
  onConfirm,
  onCancel,
  onTick,
}: {
  text: string
  instant?: boolean
  needsConfirmation: boolean
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
  onTick?: () => void
}) {
  const [done, setDone] = useState(Boolean(instant))

  return (
    <>
      <TypewriterText
        text={text}
        instant={instant}
        speed={12}
        onDone={() => {
          setDone(true)
          onTick?.()
        }}
      />
      {needsConfirmation && done ? (
        <div className="mt-3 flex gap-2">
          <Button
            size="sm"
            className="bg-brand-coral text-brand-paper hover:bg-brand-coral/90"
            onClick={onConfirm}
            disabled={busy}
          >
            Confirm
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="border-brand-ink/15 bg-transparent"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </Button>
        </div>
      ) : null}
    </>
  )
}

export default function PatientPage() {
  const { user, loading: authLoading } = useAuth()
  const { appointments, refreshMine } = useAppointments()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState("")
  const [busy, setBusy] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const bootstrapped = useRef(false)

  useEffect(() => {
    if (!user || user.role !== "patient" || bootstrapped.current) return
    bootstrapped.current = true
    void (async () => {
      await refreshMine()
      try {
        const data = await api<{
          messages: { id: string; role: string; content: string }[]
        }>("/chat/history")
        if (data.messages.length) {
          setMessages(
            data.messages
              .filter((m) => m.role === "user" || m.role === "assistant")
              .map((m) => ({
                id: m.id,
                role: m.role as "user" | "assistant",
                content: stripDashes(m.content),
                animate: false,
              }))
          )
        } else {
          setMessages([
            {
              id: "welcome",
              role: "assistant",
              content: stripDashes(
                `Hi ${user.name.split(" ")[0]}, I'm the ShifaCare booking assistant. Ask me to book, reschedule, or cancel - I'll check the real schedule and ask you to confirm before anything changes.`
              ),
              animate: true,
            },
          ])
        }
      } catch {
        setMessages([
          {
            id: "welcome",
            role: "assistant",
            content: `Hi ${user.name.split(" ")[0]}, I'm the ShifaCare booking assistant.`,
            animate: true,
          },
        ])
      }
    })()
  }, [user, refreshMine])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, busy])

  if (authLoading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-brand-paper text-sm text-muted-foreground">
        Loading...
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (user.role === "reception" || user.role === "doctor") {
    return <Navigate to="/reception" replace />
  }

  const mine = appointments.filter((a) => a.status === "BOOKED")

  async function handleSend(e?: FormEvent) {
    e?.preventDefault()
    const text = input.trim()
    if (!text || busy) return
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
        content: "Checking the clinic schedule...",
        loading: true,
      },
    ])

    try {
      const final = await streamChat(text, (event) => {
        if (event.type === "status") {
          setMessages((m) =>
            m.map((x) =>
              x.id === loadingId
                ? { ...x, content: stripDashes(event.message), loading: true }
                : x
            )
          )
        }
      })

      setMessages((m) =>
        m
          .filter((x) => x.id !== loadingId)
          .concat({
            id: `a-${Date.now()}`,
            role: "assistant",
            content: stripDashes(final.reply),
            needsConfirmation: final.needsConfirmation,
            pendingId: final.pendingId,
            animate: true,
          })
      )
      await refreshMine()
    } catch (err) {
      setMessages((m) =>
        m
          .filter((x) => x.id !== loadingId)
          .concat({
            id: `a-${Date.now()}`,
            role: "assistant",
            content:
              err instanceof Error
                ? `Sorry - ${err.message}`
                : "Sorry - something went wrong talking to the assistant.",
            animate: true,
          })
      )
    } finally {
      setBusy(false)
    }
  }

  async function resolveConfirm(accept: boolean, pendingId?: string) {
    if (busy) return
    const id =
      pendingId ||
      [...messages].reverse().find((m) => m.pendingId)?.pendingId
    if (!id) return

    setBusy(true)
    const loadingId = `l-${Date.now()}`
    setMessages((m) => [
      ...m,
      {
        id: `u-${Date.now()}`,
        role: "user",
        content: accept ? "Confirm" : "Cancel",
      },
      {
        id: loadingId,
        role: "assistant",
        content: accept ? "Saving your change..." : "Cancelling...",
        loading: true,
      },
    ])
    try {
      const data = await api<{ reply: string }>(`/confirm/${id}`, {
        method: "POST",
        body: JSON.stringify({
          action: accept ? "confirm" : "cancel",
        }),
      })
      setMessages((m) => {
        const cleared = m
          .filter((x) => x.id !== loadingId)
          .map(
            (x): ChatMessage => ({
              ...x,
              needsConfirmation: false,
              pendingId: undefined,
            })
          )
        return [
          ...cleared,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: stripDashes(data.reply),
            animate: true,
          },
        ]
      })
      await refreshMine()
    } catch (err) {
      setMessages((m) =>
        m
          .filter((x) => x.id !== loadingId)
          .concat({
            id: `a-${Date.now()}`,
            role: "assistant",
            content:
              err instanceof Error
                ? err.message
                : "Could not complete that action.",
            animate: true,
          })
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppShell title="Patient assistant">
      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.9fr]">
        <section className="flex min-h-[70vh] flex-col overflow-hidden rounded-[1.5rem] border border-brand-ink/10 bg-brand-sand/35">
          <div className="border-b border-brand-ink/10 px-5 py-4">
            <h1 className="text-lg font-semibold tracking-tight">Chat</h1>
            <p className="text-sm text-muted-foreground">
              Confirm before any booking change. Follow-ups like "Yes" or "No,
              leave it" work.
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
                    ) : msg.role === "assistant" ? (
                      <TypewriterMessage
                        text={msg.content}
                        instant={!msg.animate}
                        needsConfirmation={Boolean(msg.needsConfirmation)}
                        busy={busy}
                        onConfirm={() =>
                          void resolveConfirm(true, msg.pendingId)
                        }
                        onCancel={() =>
                          void resolveConfirm(false, msg.pendingId)
                        }
                        onTick={() =>
                          bottomRef.current?.scrollIntoView({
                            behavior: "smooth",
                          })
                        }
                      />
                    ) : (
                      msg.content
                    )}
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
