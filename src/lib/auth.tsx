import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { api } from "./api"
import type { Role } from "./clinic"

export type AuthUser = {
  id: string
  email: string
  name: string
  role: Role
}

type AuthContextValue = {
  user: AuthUser | null
  loading: boolean
  login: (
    email: string,
    password: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const data = await api<{ user: AuthUser | null }>("/auth/me")
      setUser(data.user)
    } catch {
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      refresh,
      login: async (email, password) => {
        try {
          const data = await api<{ user: AuthUser }>("/auth/login", {
            method: "POST",
            body: JSON.stringify({ email, password }),
          })
          setUser(data.user)
          return { ok: true }
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : "Login failed.",
          }
        }
      },
      logout: async () => {
        try {
          await api("/auth/logout", { method: "POST" })
        } finally {
          setUser(null)
        }
      },
    }),
    [user, loading, refresh]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within AuthProvider")
  return ctx
}
