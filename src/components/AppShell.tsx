import { Link } from "react-router-dom"
import { SignOut } from "@phosphor-icons/react"
import { useAuth } from "@/lib/auth"
import { ClinicDateBadge } from "./ClinicDateBadge"
import { Button } from "./ui/button"

export function AppShell({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  const { user, logout } = useAuth()

  return (
    <div className="min-h-[100dvh] bg-brand-paper">
      <header className="border-b border-brand-ink/10 bg-brand-paper/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <Link to="/" className="shrink-0">
              <span className="text-lg font-semibold tracking-tight text-brand-ink">
                Shifa<span className="text-brand-coral">Care</span>
              </span>
            </Link>
            <div className="hidden min-w-0 sm:block">
              <p className="truncate text-sm font-medium text-brand-ink">{title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {user?.name} · {user?.email}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <ClinicDateBadge className="hidden md:inline-flex" />
            <Button
              variant="outline"
              size="sm"
              onClick={() => void logout()}
              className="border-brand-ink/15 bg-transparent"
            >
              <SignOut className="size-3.5" weight="regular" />
              Logout
            </Button>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-4 py-3 sm:hidden">
        <ClinicDateBadge />
      </div>
      <main className="mx-auto max-w-7xl px-4 pb-10 pt-2 sm:px-6 sm:pt-6">
        {children}
      </main>
    </div>
  )
}
