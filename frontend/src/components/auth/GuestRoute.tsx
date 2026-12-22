import { Navigate, Outlet } from "react-router-dom"

import { FullPageStatus } from "@/components/layout/FullPageStatus"
import { useAuth } from "@/hooks/auth-context"
import { homePathForRole } from "@/lib/auth-errors"

export function GuestRoute() {
  const { status, role } = useAuth()

  if (status === "loading") {
    return <FullPageStatus title="Checking session" description="Please wait while we restore your session." />
  }

  if (status === "authenticated" && role) {
    return <Navigate to={homePathForRole(role)} replace />
  }

  return <Outlet />
}
