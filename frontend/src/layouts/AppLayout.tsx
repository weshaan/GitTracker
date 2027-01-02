import { useState } from "react"
import { NavLink, Outlet } from "react-router-dom"
import {
  BarChart3,
  Building2,
  FolderKanban,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Shield,
  UserRound,
  Users,
} from "lucide-react"

import { GsocModeToggle } from "@/components/gsoc/GsocModeToggle"
import { AppBrand } from "@/components/layout/AppBrand"
import { SidebarAccountFooter } from "@/components/layout/SidebarAccountFooter"
import { NotificationCentre } from "@/components/notifications/NotificationCentre"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { FilterProvider } from "@/hooks/FilterProvider"
import { GsocModeProvider } from "@/hooks/GsocModeProvider"
import { NotificationProvider } from "@/hooks/NotificationProvider"
import { useAuth } from "@/hooks/auth-context"

const primaryNavItems = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/students", label: "Students", icon: Users },
  { to: "/mentors", label: "Mentors", icon: UserRound },
  { to: "/organizations", label: "Organizations", icon: Building2 },
]

const administrationNavItems = [
  { to: "/admins", label: "Admins", icon: Shield },
  { to: "/cohorts", label: "Cohorts", icon: FolderKanban },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/gsoc-organizations", label: "GSoC organisations", icon: Building2 },
  { to: "/sync", label: "Sync", icon: RefreshCw },
]

function NavLinkItem({
  to,
  label,
  icon: Icon,
  onNavigate,
}: {
  to: string
  label: string
  icon: typeof LayoutDashboard
  onNavigate?: () => void
}) {
  return (
    <NavLink
      to={to}
      end={to === "/"}
      onClick={onNavigate}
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
      {label}
    </NavLink>
  )
}

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-1 flex-col gap-4 p-3">
      <div className="flex flex-col gap-1">
        {primaryNavItems.map((item) => (
          <NavLinkItem key={item.to} {...item} onNavigate={onNavigate} />
        ))}
      </div>
      <div className="flex flex-col gap-1">
        <p className="px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Administration
        </p>
        {administrationNavItems.map((item) => (
          <NavLinkItem key={item.to} {...item} onNavigate={onNavigate} />
        ))}
      </div>
    </nav>
  )
}

function Brand() {
  return (
    <div className="px-4 py-5">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Admin</p>
      <h1 className="mt-2">
        <AppBrand titleClassName="text-base" />
      </h1>
    </div>
  )
}

export function AppLayout() {
  const { user, signOut } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <FilterProvider>
      <GsocModeProvider>
      <NotificationProvider>
      <div className="flex h-svh overflow-hidden bg-muted/30">
        <aside className="hidden h-svh w-64 shrink-0 flex-col overflow-y-auto border-r bg-sidebar text-sidebar-foreground md:flex">
          <Brand />
          <Separator />
          <NavItems />
          <div className="mt-auto">
            <Separator />
            <SidebarAccountFooter
            userLabel={user?.email ?? ""}
            onSignOut={() => {
              void signOut()
            }}
          />
          </div>
        </aside>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <header className="flex shrink-0 items-center justify-between border-b bg-background px-4 py-3 md:px-6">
            <div className="flex items-center gap-2">
              <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetTrigger asChild>
                  <Button variant="outline" size="icon" className="md:hidden">
                    <Menu />
                    <span className="sr-only">Open navigation</span>
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-72 p-0">
                  <SheetHeader>
                    <SheetTitle>
                      <AppBrand titleClassName="text-base" />
                    </SheetTitle>
                  </SheetHeader>
                  <NavItems onNavigate={() => setMobileOpen(false)} />
                  <SidebarAccountFooter
                    userLabel={user?.email ?? ""}
                    onSignOut={() => {
                      void signOut()
                    }}
                  />
                </SheetContent>
              </Sheet>
              <div>
                <p className="text-sm font-medium">Administrator console</p>
                <p className="text-xs text-muted-foreground">Cohort activity and account management</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <GsocModeToggle />
              <div className="md:hidden">
                <NotificationCentre placement="down" />
              </div>
              <p className="hidden truncate text-xs text-muted-foreground sm:block">{user?.email}</p>
              <Button
                variant="outline"
                size="sm"
                className="md:hidden"
                onClick={() => {
                  void signOut()
                }}
              >
                Logout
              </Button>
            </div>
          </header>
          <main className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
            <Outlet />
          </main>
        </div>
      </div>
      </NotificationProvider>
      </GsocModeProvider>
    </FilterProvider>
  )
}
