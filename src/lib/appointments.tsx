import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import {
  seedAppointments,
  type Appointment,
  type ChangeLogEntry,
} from "./clinic"

type AppointmentsContextValue = {
  appointments: Appointment[]
  changeLog: ChangeLogEntry[]
  resetDemo: () => void
  upsertAppointment: (apt: Appointment, log?: Omit<ChangeLogEntry, "id" | "time">) => void
  cancelAppointment: (id: string, by: string) => void
}

const AppointmentsContext = createContext<AppointmentsContextValue | null>(null)

export function AppointmentsProvider({ children }: { children: ReactNode }) {
  const [appointments, setAppointments] = useState<Appointment[]>(() =>
    seedAppointments()
  )
  const [changeLog, setChangeLog] = useState<ChangeLogEntry[]>([])

  const value = useMemo<AppointmentsContextValue>(
    () => ({
      appointments,
      changeLog,
      resetDemo: () => {
        setAppointments(seedAppointments())
        setChangeLog([])
      },
      upsertAppointment: (apt, log) => {
        setAppointments((prev) => {
          const exists = prev.some((a) => a.id === apt.id)
          if (exists) return prev.map((a) => (a.id === apt.id ? apt : a))
          return [...prev, apt]
        })
        if (log) {
          setChangeLog((prev) => [
            {
              id: `log-${Date.now()}`,
              time: new Date().toISOString(),
              ...log,
            },
            ...prev,
          ])
        }
      },
      cancelAppointment: (id, by) => {
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === id ? { ...a, status: "CANCELLED" as const } : a
          )
        )
        setChangeLog((prev) => [
          {
            id: `log-${Date.now()}`,
            appointmentId: id,
            action: "Cancelled",
            by,
            time: new Date().toISOString(),
          },
          ...prev,
        ])
      },
    }),
    [appointments, changeLog]
  )

  return (
    <AppointmentsContext.Provider value={value}>
      {children}
    </AppointmentsContext.Provider>
  )
}

export function useAppointments() {
  const ctx = useContext(AppointmentsContext)
  if (!ctx) throw new Error("useAppointments must be used within provider")
  return ctx
}
