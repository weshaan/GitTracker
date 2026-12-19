import type { Session, User } from "@supabase/supabase-js"

import { getNotAdminMessage, mapAuthError, validateLoginInput } from "@/lib/auth-errors"
import { requireSupabase } from "@/lib/supabase"
import type { AdminRecord } from "@/types/auth"

export class AuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "AuthError"
  }
}

export async function getCurrentSession(): Promise<Session | null> {
  const client = requireSupabase()
  const { data, error } = await client.auth.getSession()

  if (error) {
    throw new AuthError(mapAuthError(error))
  }

  return data.session
}

export async function fetchAdminRecord(userId: string): Promise<AdminRecord | null> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("admins")
    .select("user_id, email")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) {
    throw new AuthError(mapAuthError(error))
  }

  return data
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
): Promise<{ session: Session; user: User }> {
  const validationError = validateLoginInput(email, password)
  if (validationError) {
    throw new AuthError(validationError)
  }

  const client = requireSupabase()
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  })

  if (error) {
    throw new AuthError(mapAuthError(error))
  }

  if (!data.session || !data.user) {
    throw new AuthError("Unable to sign in. Please try again.")
  }

  const admin = await fetchAdminRecord(data.user.id)
  if (!admin) {
    await client.auth.signOut()
    throw new AuthError(getNotAdminMessage())
  }

  return { session: data.session, user: data.user }
}

export async function signOutCurrentUser(): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.auth.signOut()

  if (error) {
    throw new AuthError(mapAuthError(error))
  }
}
