import { Link } from "react-router-dom"
import { motion } from "motion/react"
import {
  ArrowRight,
  ChatText,
  ShieldCheck,
  Stethoscope,
} from "@phosphor-icons/react"
import { ClinicDateBadge } from "@/components/ClinicDateBadge"

const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: 0.08 * i, duration: 0.55, ease: [0.22, 1, 0.36, 1] },
  }),
}

export default function LandingPage() {
  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-brand-paper text-brand-ink">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 50% at 85% 10%, rgba(251,226,154,0.65), transparent 55%), radial-gradient(ellipse 50% 40% at 5% 90%, rgba(232,96,74,0.12), transparent 50%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.45'/%3E%3C/svg%3E\")",
          backgroundSize: "180px 180px",
          mixBlendMode: "multiply",
        }}
      />

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="text-xl font-semibold tracking-tight"
        >
          Shifa<span className="text-brand-coral">Care</span>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1 }}
        >
          <Link
            to="/login"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand-ink px-2.5 text-sm font-medium text-brand-paper transition hover:bg-brand-ink/90"
          >
            Sign in
            <ArrowRight className="size-4" weight="regular" />
          </Link>
        </motion.div>
      </header>

      <section className="relative z-10 mx-auto grid min-h-[calc(100dvh-5.5rem)] max-w-6xl grid-cols-1 items-center gap-10 px-5 pb-16 pt-6 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:pb-20">
        <div>
          <motion.div custom={0} variants={fadeUp} initial="hidden" animate="show">
            <ClinicDateBadge />
          </motion.div>

          <motion.h1
            custom={1}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            className="mt-7 max-w-[14ch] text-[2.75rem] font-semibold leading-[1.05] tracking-tight sm:text-6xl lg:text-[4.25rem]"
          >
            ShifaCare
          </motion.h1>

          <motion.p
            custom={2}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            className="mt-5 max-w-[36ch] text-lg leading-relaxed text-brand-ink/70 sm:text-xl"
          >
            Book, move, or cancel clinic visits in plain language. The assistant
            checks real schedules — you confirm before anything changes.
          </motion.p>

          <motion.div
            custom={3}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            className="mt-8 flex flex-wrap items-center gap-3"
          >
            <Link
              to="/login"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-coral px-3 text-sm font-medium text-brand-paper transition hover:bg-brand-coral/90"
            >
              Open clinic chat
              <ArrowRight className="size-4" weight="regular" />
            </Link>
            <a
              href="#how"
              className="inline-flex h-9 items-center rounded-lg border border-brand-ink/15 px-3 text-sm font-medium text-brand-ink transition hover:bg-brand-sand/60"
            >
              How it works
            </a>
          </motion.div>

          <motion.p
            custom={4}
            variants={fadeUp}
            initial="hidden"
            animate="show"
            className="mt-6 text-sm text-muted-foreground"
          >
            ShifaCare Family Clinic · Islamabad · 30-minute slots · closed weekends
          </motion.p>
        </div>

        <motion.div
          initial={{ opacity: 0, x: 28 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.7, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="relative"
        >
          <div className="absolute -inset-4 rounded-[2rem] bg-brand-sun/40 blur-2xl" />
          <div className="relative overflow-hidden rounded-[1.75rem] border border-brand-ink/10 bg-brand-sand/80 p-6 shadow-[0_30px_80px_-40px_rgba(43,29,22,0.45)] sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-brand-ink/60">Patient assistant</p>
              <span className="rounded-full bg-brand-paper px-2.5 py-1 text-[11px] font-medium text-brand-coral">
                Live schedule
              </span>
            </div>
            <div className="mt-6 space-y-4">
              <ChatBubble side="user">
                I&apos;m busy the day after tomorrow — can we move my appointment to Friday, same time?
              </ChatBubble>
              <ChatBubble side="assistant">
                Checking Dr. Nadia&apos;s availability on Friday 18 December…
              </ChatBubble>
              <div className="rounded-2xl border border-brand-coral/25 bg-brand-paper p-4">
                <p className="text-sm leading-relaxed text-brand-ink">
                  11:00 on Fri 18 Dec is free. Move your appointment from Thu 17 Dec
                  11:00 to Fri 18 Dec 11:00?
                </p>
                <div className="mt-3 flex gap-2">
                  <span className="rounded-lg bg-brand-coral px-3 py-1.5 text-xs font-medium text-brand-paper">
                    Confirm
                  </span>
                  <span className="rounded-lg border border-brand-ink/15 px-3 py-1.5 text-xs font-medium text-brand-ink">
                    Cancel
                  </span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      <section
        id="how"
        className="relative z-10 border-t border-brand-ink/10 bg-brand-sand/40"
      >
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 sm:px-8 md:grid-cols-3">
          {[
            {
              icon: ChatText,
              title: "Chat in plain language",
              body: "Ask to book, reschedule, or cancel — including Roman Urdu like “parson busy hoon”.",
            },
            {
              icon: ShieldCheck,
              title: "Confirm before change",
              body: "Nothing is saved until you press Confirm. Cancel leaves your appointments untouched.",
            },
            {
              icon: Stethoscope,
              title: "Real clinic rules",
              body: "Working hours, 30-min slots, no double booking — enforced by the system, not the AI’s text.",
            },
          ].map((item) => (
            <div key={item.title} className="max-w-sm">
              <item.icon className="size-5 text-brand-coral" weight="regular" />
              <h2 className="mt-4 text-lg font-semibold tracking-tight">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-brand-ink/65">{item.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function ChatBubble({
  side,
  children,
}: {
  side: "user" | "assistant"
  children: React.ReactNode
}) {
  const isUser = side === "user"
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
          isUser
            ? "bg-brand-ink text-brand-paper"
            : "border border-brand-ink/10 bg-brand-paper text-brand-ink"
        }`}
      >
        {children}
      </div>
    </div>
  )
}
