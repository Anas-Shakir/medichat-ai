import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { DEMO_USERS, type DemoUser } from "./clinic"

type AuthContextValue = {
  user: DemoUser | null
  login: (email: string, password: string) => { ok: true } | { ok: false; error: string }
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)
const STORAGE_KEY = "shifacare-demo-user"

function readStoredUser(): DemoUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const email = JSON.parse(raw) as string
    return DEMO_USERS.find((u) => u.email === email) ?? null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<DemoUser | null>(() =>
    typeof window === "undefined" ? null : readStoredUser()
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      login: (email, password) => {
        const match = DEMO_USERS.find(
          (u) =>
            u.email.toLowerCase() === email.trim().toLowerCase() &&
            u.password === password
        )
        if (!match) {
          return { ok: false, error: "Invalid email or password." }
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(match.email))
        setUser(match)
        return { ok: true }
      },
      logout: () => {
        localStorage.removeItem(STORAGE_KEY)
        setUser(null)
      },
    }),
    [user]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within AuthProvider")
  return ctx
}
