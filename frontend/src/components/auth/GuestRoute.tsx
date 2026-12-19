import { Navigate, Outlet } from "react-router-dom"

import { FullPageStatus } from "@/components/layout/FullPageStatus"
import { useAuth } from "@/hooks/auth-context"

export function GuestRoute() {
  const { status, isAdmin } = useAuth()

  if (status === "loading") {
    return <FullPageStatus title="Checking session" description="Please wait while we restore your session." />
  }

  if (status === "authenticated" && isAdmin) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
