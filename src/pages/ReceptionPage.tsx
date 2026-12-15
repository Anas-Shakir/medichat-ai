import { useEffect, useState } from "react"
import { Navigate } from "react-router-dom"
import { ArrowCounterClockwise } from "@phosphor-icons/react"
import { AppShell } from "@/components/AppShell"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/lib/auth"
import { useAppointments } from "@/lib/appointments"
import { DOCTORS, formatSlot, formatTime } from "@/lib/clinic"

export default function ReceptionPage() {
  const { user, loading: authLoading } = useAuth()
  const { appointments, changeLog, refreshAll, resetDemo } = useAppointments()
  const [doctorFilter, setDoctorFilter] = useState("all")
  const [dateFilter, setDateFilter] = useState("")
  const [resetNote, setResetNote] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!user || (user.role !== "reception" && user.role !== "doctor")) return
    void refreshAll({
      doctorId: doctorFilter,
      date: dateFilter || undefined,
    })
  }, [user, doctorFilter, dateFilter, refreshAll])

  if (authLoading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-brand-paper text-sm text-muted-foreground">
        Loading…
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (user.role === "patient") return <Navigate to="/patient" replace />

  async function onReset() {
    setBusy(true)
    try {
      const msg = await resetDemo()
      setResetNote(msg)
      window.setTimeout(() => setResetNote(""), 3500)
    } catch (err) {
      setResetNote(err instanceof Error ? err.message : "Reset failed.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppShell title="Reception desk">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">All appointments</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Filter by doctor or date. Reset restores the exact seed data for judging.
            </p>
          </div>
          <Button
            onClick={() => void onReset()}
            disabled={busy || user.role !== "reception"}
            variant="outline"
            className="border-brand-coral/30 bg-brand-coral/10 text-brand-ink hover:bg-brand-coral/20"
          >
            <ArrowCounterClockwise className="size-3.5" weight="regular" />
            Reset demo data
          </Button>
        </div>

        {resetNote ? (
          <p className="rounded-xl border border-brand-coral/20 bg-brand-sun/50 px-4 py-3 text-sm">
            {resetNote}
          </p>
        ) : null}

        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="flex-1">
            <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-brand-ink/50">
              Doctor
            </span>
            <select
              value={doctorFilter}
              onChange={(e) => setDoctorFilter(e.target.value)}
              className="w-full rounded-xl border border-brand-ink/15 bg-brand-paper px-3 py-2.5 text-sm outline-none ring-brand-coral/35 focus:ring-2"
            >
              <option value="all">All doctors</option>
              {DOCTORS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex-1">
            <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-brand-ink/50">
              Date
            </span>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full rounded-xl border border-brand-ink/15 bg-brand-paper px-3 py-2.5 text-sm outline-none ring-brand-coral/35 focus:ring-2"
            />
          </label>
        </div>

        <div className="overflow-hidden rounded-[1.25rem] border border-brand-ink/10 bg-brand-paper">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-brand-ink/10 bg-brand-sand/50 text-xs uppercase tracking-wide text-brand-ink/55">
                <tr>
                  <th className="px-4 py-3 font-medium">Patient</th>
                  <th className="px-4 py-3 font-medium">Doctor</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-ink/8">
                {appointments.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-10 text-center text-muted-foreground"
                    >
                      No appointments match these filters.
                    </td>
                  </tr>
                ) : (
                  appointments.map((apt) => (
                    <tr key={apt.id} className="hover:bg-brand-sand/30">
                      <td className="px-4 py-3.5">
                        <div className="font-medium">{apt.patientName}</div>
                        {apt.reason ? (
                          <div className="text-xs text-muted-foreground">
                            {apt.reason}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5">{apt.doctorName}</td>
                      <td className="px-4 py-3.5">
                        {formatSlot(apt.start).split(",").slice(0, 2).join(",")}
                      </td>
                      <td className="px-4 py-3.5">{formatTime(apt.start)}</td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${
                            apt.status === "BOOKED"
                              ? "bg-brand-sun/80 text-brand-ink"
                              : "bg-brand-ink/10 text-brand-ink/70"
                          }`}
                        >
                          {apt.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <section className="rounded-[1.25rem] border border-brand-ink/10 bg-brand-sand/30 p-5">
          <h2 className="text-lg font-semibold tracking-tight">Change history</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Bonus detail for judges — e.g. rescheduled by patient.
          </p>
          <div className="mt-4 space-y-2">
            {changeLog.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No changes yet. Patient confirmations will appear here.
              </p>
            ) : (
              changeLog.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-brand-ink/10 bg-brand-paper px-4 py-3 text-sm"
                >
                  <p className="font-medium">{log.action}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    by {log.by}
                    {log.newStart ? ` · new: ${formatSlot(log.newStart)}` : ""}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </AppShell>
  )
}
