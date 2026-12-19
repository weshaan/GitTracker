import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import type { Session, User } from "@supabase/supabase-js"

import { AuthContext } from "@/hooks/auth-context"
import { getNotAdminMessage, mapAuthError } from "@/lib/auth-errors"
import { supabase, supabaseConfigError } from "@/lib/supabase"
import {
  fetchAdminRecord,
  signInWithEmailPassword,
  signOutCurrentUser,
} from "@/services/auth"
import type { AuthContextValue, AuthStatus } from "@/types/auth"

type AuthProviderProps = {
  children: ReactNode
}

async function resolveAdminAccess(user: User | null): Promise<boolean> {
  if (!user) {
    return false
  }

  const admin = await fetchAdminRecord(user.id)
  return admin !== null
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [status, setStatus] = useState<AuthStatus>(
    supabase ? "loading" : "unauthenticated",
  )
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [error, setError] = useState<string | null>(supabaseConfigError)

  const applySession = useCallback(async (nextSession: Session | null) => {
    if (!nextSession?.user) {
      setSession(null)
      setUser(null)
      setIsAdmin(false)
      setStatus("unauthenticated")
      return
    }

    try {
      const admin = await resolveAdminAccess(nextSession.user)
      if (!admin) {
        await signOutCurrentUser()
        setSession(null)
        setUser(null)
        setIsAdmin(false)
        setError(getNotAdminMessage())
        setStatus("unauthenticated")
        return
      }

      setSession(nextSession)
      setUser(nextSession.user)
      setIsAdmin(true)
      setError(null)
      setStatus("authenticated")
    } catch (caught) {
      setSession(null)
      setUser(null)
      setIsAdmin(false)
      setError(mapAuthError(caught))
      setStatus("unauthenticated")
    }
  }, [])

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
    setIsAdmin(true)
    setStatus("authenticated")
  }, [])

  const signOut = useCallback(async () => {
    await signOutCurrentUser()
    setSession(null)
    setUser(null)
    setIsAdmin(false)
    setStatus("unauthenticated")
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      user,
      isAdmin,
      error,
      signIn,
      signOut,
    }),
    [status, session, user, isAdmin, error, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
