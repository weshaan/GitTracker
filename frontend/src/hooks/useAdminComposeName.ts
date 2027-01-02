import { useAuth } from "@/hooks/auth-context"
import { useAsync } from "@/hooks/useAsync"
import { getOwnAdminRecord } from "@/services/admins"

export function useAdminComposeName(fallback = "Administrator"): string {
  const { user, isAdmin } = useAuth()
  const state = useAsync(async () => {
    if (!isAdmin || !user?.id) {
      return null
    }
    return getOwnAdminRecord(user.id)
  }, `${isAdmin}:${user?.id ?? ""}`)

  const name = state.data?.full_name?.trim()
  if (name) {
    return name
  }
  const email = state.data?.email?.trim()
  if (email) {
    return email
  }
  return fallback
}