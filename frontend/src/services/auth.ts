import type { Session, User } from "@supabase/supabase-js"

import {
  getInactiveAdminMessage,
  getInactiveMentorMessage,
  getNotAuthorizedMessage,
  mapAuthError,
  validateLoginInput,
} from "@/lib/auth-errors"
import { requireSupabase } from "@/lib/supabase"
import type { AccessRecord, AdminRecord, MentorRecord } from "@/types/auth"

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
    .select("user_id, email, full_name, is_active, created_at")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) {
    throw new AuthError(mapAuthError(error))
  }

  return data
}

export async function fetchMentorRecord(userId: string): Promise<MentorRecord | null> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("mentors")
    .select("id, user_id, full_name, github_username, email, is_active")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) {
    throw new AuthError(mapAuthError(error))
  }

  return data
}

export async function resolveAccess(userId: string): Promise<AccessRecord | null> {
  const admin = await fetchAdminRecord(userId)
  if (admin) {
    if (admin.is_active === false) {
      throw new AuthError(getInactiveAdminMessage())
    }
    return { role: "admin", admin, mentor: null }
  }

  const mentor = await fetchMentorRecord(userId)
  if (!mentor) {
    return null
  }

  if (!mentor.is_active) {
    throw new AuthError(getInactiveMentorMessage())
  }

  return { role: "mentor", admin: null, mentor }
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
): Promise<{ session: Session; user: User; access: AccessRecord }> {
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

  try {
    const access = await resolveAccess(data.user.id)
    if (!access) {
      await client.auth.signOut()
      throw new AuthError(getNotAuthorizedMessage())
    }

    return { session: data.session, user: data.user, access }
  } catch (caught) {
    await client.auth.signOut()
    if (caught instanceof AuthError) {
      throw caught
    }
    throw new AuthError(mapAuthError(caught))
  }
}

export async function signOutCurrentUser(): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.auth.signOut()

  if (error) {
    throw new AuthError(mapAuthError(error))
  }
}
