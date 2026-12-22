import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import type { Session, User } from "@supabase/supabase-js"

import { AuthContext } from "@/hooks/auth-context"
import {
  getNotAuthorizedMessage,
  mapAuthError,
} from "@/lib/auth-errors"
import { supabase, supabaseConfigError } from "@/lib/supabase"
import {
  AuthError,
  resolveAccess,
  signInWithEmailPassword,
  signOutCurrentUser,
} from "@/services/auth"
import type {
  AppRole,
  AuthContextValue,
  AuthStatus,
  MentorRecord,
} from "@/types/auth"

type AuthProviderProps = {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [status, setStatus] = useState<AuthStatus>(
    supabase ? "loading" : "unauthenticated",
  )
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [role, setRole] = useState<AppRole | null>(null)
  const [mentor, setMentor] = useState<MentorRecord | null>(null)
  const [error, setError] = useState<string | null>(supabaseConfigError)

  const clearSession = useCallback((nextError: string | null = null) => {
    setSession(null)
    setUser(null)
    setRole(null)
    setMentor(null)
    setError(nextError)
    setStatus("unauthenticated")
  }, [])

  const applySession = useCallback(async (nextSession: Session | null) => {
    if (!nextSession?.user) {
      clearSession()
      return
    }

    try {
      const access = await resolveAccess(nextSession.user.id)
      if (!access) {
        await signOutCurrentUser()
        clearSession(getNotAuthorizedMessage())
        return
      }

      setSession(nextSession)
      setUser(nextSession.user)
      setRole(access.role)
      setMentor(access.mentor)
      setError(null)
      setStatus("authenticated")
    } catch (caught) {
      try {
        await signOutCurrentUser()
      } catch {
        // Keep the local session cleared even if sign-out fails.
      }
      clearSession(
        caught instanceof AuthError ? caught.message : mapAuthError(caught),
      )
    }
  }, [clearSession])

  useEffect(() => {
    if (!supabase) {
      return
    }

    let isMounted = true

    supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!isMounted) {
          return
        }

        if (sessionError) {
          setError(mapAuthError(sessionError))
          setStatus("unauthenticated")
          return
        }

        return applySession(data.session)
      })
      .catch((caught: unknown) => {
        if (!isMounted) {
          return
        }

        setError(mapAuthError(caught))
        setStatus("unauthenticated")
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void applySession(nextSession)
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [applySession])

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null)
    const result = await signInWithEmailPassword(email, password)
    setSession(result.session)
    setUser(result.user)
    setRole(result.access.role)
    setMentor(result.access.mentor)
    setStatus("authenticated")
    return result.access.role
  }, [])

  const signOut = useCallback(async () => {
    await signOutCurrentUser()
    clearSession()
  }, [clearSession])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      user,
      role,
      isAdmin: role === "admin",
      isMentor: role === "mentor",
      mentor,
      error,
      signIn,
      signOut,
    }),
    [status, session, user, role, mentor, error, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
