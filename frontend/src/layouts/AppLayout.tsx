import { NavLink, Outlet } from "react-router-dom"
import { LayoutDashboard, LogOut } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { useAuth } from "@/hooks/auth-context"

const navItems = [{ to: "/", label: "Dashboard", icon: LayoutDashboard }]

export function AppLayout() {
  const { user, signOut } = useAuth()

  return (
    <div className="flex min-h-svh bg-muted/30">
      <aside className="flex w-64 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground">
        <div className="px-4 py-5">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Admin
          </p>
          <h1 className="mt-1 text-base font-semibold">Open Source Tracker</h1>
        </div>
        <Separator />
        <nav className="flex flex-1 flex-col gap-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end
                className={({ isActive }) =>
                  [
                    "flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
                    isActive
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
                  ].join(" ")
                }
              >
                <Icon className="size-4" />
                {item.label}
              </NavLink>
            )
          })}
          <p className="mt-4 px-3 text-xs text-muted-foreground">
            Student management and analytics will appear here in later milestones.
          </p>
        </nav>
        <Separator />
        <div className="space-y-3 p-4">
          <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => {
              void signOut()
            }}
          >
            <LogOut />
            Logout
          </Button>
        </div>
      </aside>
      <main className="flex-1 overflow-auto p-6">
        <Outlet />
      </main>
    </div>
  )
}
