import type { Session, User } from "@supabase/supabase-js"

export type AuthStatus = "loading" | "authenticated" | "unauthenticated"

export type AppRole = "admin" | "mentor"

export type AuthContextValue = {
  status: AuthStatus
  session: Session | null
  user: User | null
  role: AppRole | null
  isAdmin: boolean
  isMentor: boolean
  mentor: MentorRecord | null
  error: string | null
  signIn: (email: string, password: string) => Promise<AppRole>
  signOut: () => Promise<void>
}

export type AdminRecord = {
  user_id: string
  email: string
  full_name?: string | null
  is_active?: boolean
  created_at?: string
}

export type MentorRecord = {
  id: string
  user_id: string
  full_name: string
  github_username: string | null
  email: string
  is_active: boolean
  created_at?: string
  updated_at?: string
}

export type AccessRecord = {
  role: AppRole
  admin: AdminRecord | null
  mentor: MentorRecord | null
}
