import { Navigate, Outlet, useLocation } from "react-router-dom"

import { FullPageStatus } from "@/components/layout/FullPageStatus"
import { useAuth } from "@/hooks/auth-context"

export function ProtectedRoute() {
  const { status, isAdmin, isMentor } = useAuth()
  const location = useLocation()

  if (status === "loading") {
    return <FullPageStatus title="Checking session" description="Please wait while we restore your session." />
  }

  if (status !== "authenticated") {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (isMentor) {
    return <Navigate to="/mentor" replace />
  }

  if (!isAdmin) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return <Outlet />
}
