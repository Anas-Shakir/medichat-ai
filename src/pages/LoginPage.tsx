import { FormEvent, useState } from "react"
import { Link, Navigate, useNavigate } from "react-router-dom"
import { motion } from "motion/react"
import { ArrowRight } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/lib/auth"
import { DEMO_USERS } from "@/lib/clinic"

export default function LoginPage() {
  const { user, loading, login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState("bilal@shifacare.example")
  const [password, setPassword] = useState("Demo123!")
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)

  if (!loading && user) {
    if (user.role === "reception" || user.role === "doctor") {
      return <Navigate to="/reception" replace />
    }
    return <Navigate to="/patient" replace />
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError("")
    const result = await login(email, password)
    setSubmitting(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    const match = DEMO_USERS.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase()
    )
    if (match?.role === "reception" || match?.role === "doctor") {
      navigate("/reception")
    } else {
      navigate("/patient")
    }
  }

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-brand-paper px-4 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 55% 40% at 20% 20%, rgba(251,226,154,0.7), transparent 60%), radial-gradient(ellipse 40% 35% at 90% 80%, rgba(232,96,74,0.1), transparent 55%)",
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-md"
      >
        <Link to="/" className="mb-8 inline-block text-xl font-semibold tracking-tight">
          Shifa<span className="text-brand-coral">Care</span>
        </Link>

        <div className="rounded-[1.5rem] border border-brand-ink/10 bg-brand-sand/50 p-6 sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Use a demo account. No signup, OTP, or captcha — judges log in with
            these exact credentials.
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-brand-ink/55">
                Email
              </span>
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-brand-ink/15 bg-brand-paper px-3.5 py-2.5 text-sm outline-none ring-brand-coral/40 focus:ring-2"
                required
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-brand-ink/55">
                Password
              </span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-brand-ink/15 bg-brand-paper px-3.5 py-2.5 text-sm outline-none ring-brand-coral/40 focus:ring-2"
                required
              />
            </label>

            {error ? (
              <p className="rounded-lg bg-brand-coral/10 px-3 py-2 text-sm text-brand-coral">
                {error}
              </p>
            ) : null}

            <Button
              type="submit"
              size="lg"
              disabled={submitting || loading}
              className="w-full bg-brand-coral text-brand-paper hover:bg-brand-coral/90"
            >
              {submitting ? "Signing in…" : "Continue"}
              <ArrowRight className="size-4" weight="regular" />
            </Button>
          </form>
        </div>

        <div className="mt-5 rounded-[1.25rem] border border-brand-ink/10 bg-brand-paper/80 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-brand-ink/45">
            Quick fill
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEMO_USERS.filter((u) => u.role !== "doctor").map((u) => (
              <button
                key={u.email}
                type="button"
                onClick={() => {
                  setEmail(u.email)
                  setPassword(u.password)
                  setError("")
                }}
                className="rounded-full border border-brand-ink/10 bg-brand-sand/70 px-3 py-1.5 text-xs font-medium text-brand-ink transition hover:border-brand-coral/40 hover:bg-brand-sun/50"
              >
                {u.role === "reception" ? "Reception" : u.name.split(" ")[0]}
              </button>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  )
}
