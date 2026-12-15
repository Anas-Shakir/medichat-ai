import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"
import { AuthProvider, useAuth } from "@/lib/auth"
import { AppointmentsProvider } from "@/lib/appointments"
import LandingPage from "@/pages/LandingPage"
import LoginPage from "@/pages/LoginPage"
import PatientPage from "@/pages/PatientPage"
import ReceptionPage from "@/pages/ReceptionPage"

function HomeRedirect() {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-brand-paper text-sm text-muted-foreground">
        Loading…
      </div>
    )
  }
  if (!user) return <LandingPage />
  if (user.role === "reception" || user.role === "doctor") {
    return <Navigate to="/reception" replace />
  }
  return <Navigate to="/patient" replace />
}

export default function App() {
  return (
    <AuthProvider>
      <AppointmentsProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/patient" element={<PatientPage />} />
            <Route path="/reception" element={<ReceptionPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AppointmentsProvider>
    </AuthProvider>
  )
}
