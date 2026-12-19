import type { Session, User } from "@supabase/supabase-js"

export type AuthStatus = "loading" | "authenticated" | "unauthenticated"

export type AuthContextValue = {
  status: AuthStatus
  session: Session | null
  user: User | null
  isAdmin: boolean
  error: string | null
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

export type AdminRecord = {
  user_id: string
  email: string
}
