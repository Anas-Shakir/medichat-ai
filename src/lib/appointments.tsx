import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { api } from "./api"
import type { Appointment, ChangeLogEntry } from "./clinic"

type AppointmentsContextValue = {
  appointments: Appointment[]
  changeLog: ChangeLogEntry[]
  loading: boolean
  refreshMine: () => Promise<void>
  refreshAll: (filters?: { doctorId?: string; date?: string }) => Promise<void>
  resetDemo: () => Promise<string>
}

const AppointmentsContext = createContext<AppointmentsContextValue | null>(null)

export function AppointmentsProvider({ children }: { children: ReactNode }) {
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [changeLog, setChangeLog] = useState<ChangeLogEntry[]>([])
  const [loading, setLoading] = useState(false)

  const refreshMine = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api<{ appointments: Appointment[] }>("/appointments/mine")
      setAppointments(data.appointments)
    } finally {
      setLoading(false)
    }
  }, [])

  const refreshAll = useCallback(
    async (filters?: { doctorId?: string; date?: string }) => {
      setLoading(true)
      try {
        const qs = new URLSearchParams()
        if (filters?.doctorId && filters.doctorId !== "all") {
          qs.set("doctorId", filters.doctorId)
        }
        if (filters?.date) qs.set("date", filters.date)
        const q = qs.toString()
        const data = await api<{
          appointments: Appointment[]
          changeLog: ChangeLogEntry[]
        }>(`/appointments${q ? `?${q}` : ""}`)
        setAppointments(data.appointments)
        setChangeLog(data.changeLog)
      } finally {
        setLoading(false)
      }
    },
    []
  )

  const resetDemo = useCallback(async () => {
    const data = await api<{ message: string }>("/demo/reset", { method: "POST" })
    await refreshAll()
    return data.message
  }, [refreshAll])

  const value = useMemo(
    () => ({
      appointments,
      changeLog,
      loading,
      refreshMine,
      refreshAll,
      resetDemo,
    }),
    [appointments, changeLog, loading, refreshMine, refreshAll, resetDemo]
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
