import { useState } from "react"
import { NavLink, Outlet } from "react-router-dom"
import { Building2, CalendarDays, LayoutDashboard, Menu, Users, UserRound } from "lucide-react"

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
import { useAsync } from "@/hooks/useAsync"
import { countPendingMentorNoteAdminCommentsForMentor } from "@/services/mentor-note-admin-comments"
import { Badge } from "@/components/ui/badge"

const navItems = [
  { to: "/mentor", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/mentor/activity", label: "Student Activity", icon: Users, end: false },
  { to: "/mentor/students", label: "My Students", icon: UserRound, end: false },
  { to: "/mentor/calendar", label: "Calendar", icon: CalendarDays, end: false },
  { to: "/mentor/organizations", label: "Organizations", icon: Building2, end: false },
  { to: "/mentor/gsoc-organizations", label: "GSoC organisations", icon: Building2, end: false },
]

function NavItems({
  onNavigate,
  pendingAdminComments,
}: {
  onNavigate?: () => void
  pendingAdminComments: number
}) {
  return (
    <nav className="flex flex-1 flex-col gap-1 p-3">
      {navItems.map((item) => {
        const Icon = item.icon
        const showPendingBadge = item.to === "/mentor/students" && pendingAdminComments > 0
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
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
            <span className="flex flex-1 items-center justify-between gap-2">
              {item.label}
              {showPendingBadge ? (
                <Badge variant="secondary" className="tabular-nums">
                  {pendingAdminComments > 99 ? "99+" : pendingAdminComments}
                </Badge>
              ) : null}
            </span>
          </NavLink>
        )
      })}
    </nav>
  )
}

function Brand() {
  return (
    <div className="px-4 py-5">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Mentor</p>
      <h1 className="mt-2">
        <AppBrand titleClassName="text-base" />
      </h1>
    </div>
  )
}

export function MentorLayout() {
  const { user, mentor, signOut } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const pendingState = useAsync(async () => {
    if (!mentor?.id) {
      return 0
    }
    return countPendingMentorNoteAdminCommentsForMentor(mentor.id)
  }, mentor?.id ?? "no-mentor")
  const pendingAdminComments = pendingState.data ?? 0

  return (
        <FilterProvider>
      <GsocModeProvider>
        <NotificationProvider>
        <div className="flex h-svh overflow-hidden bg-muted/30">
          <aside className="hidden h-svh w-64 shrink-0 flex-col overflow-y-auto border-r bg-sidebar text-sidebar-foreground md:flex">
            <Brand />
            <Separator />
            <NavItems pendingAdminComments={pendingAdminComments} />
            <div className="mt-auto">
              <Separator />
              <SidebarAccountFooter
              userLabel={mentor?.full_name || user?.email || ""}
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
                    <NavItems
                      onNavigate={() => setMobileOpen(false)}
                      pendingAdminComments={pendingAdminComments}
                    />
                    <SidebarAccountFooter
                      userLabel={mentor?.full_name || user?.email || ""}
                      onSignOut={() => {
                        void signOut()
                      }}
                    />
                  </SheetContent>
                </Sheet>
                <div>
                  <p className="text-sm font-medium">Mentor workspace</p>
                  <p className="text-xs text-muted-foreground">Cohort activity and assigned organizations</p>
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
