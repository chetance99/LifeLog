import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured } from '@/lib/env'
import { supabase } from '@/lib/supabase'
import { clearPrivateCaches, clearUserLocalData } from '@/lib/drafts'
import { signOutCurrentDevice } from '@/services/auth'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'unconfigured'

interface AuthContextValue {
  status: AuthStatus
  session: Session | null
  user: User | null
  signOut: () => Promise<void>
  /** Called after the server confirms the account and its data were deleted. */
  completeAccountDeletion: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<AuthStatus>(() =>
    isSupabaseConfigured && supabase ? 'loading' : 'unconfigured',
  )
  const [session, setSession] = useState<Session | null>(null)
  const previousUserIdRef = useRef<string | null>(null)
  const sessionRef = useRef<Session | null>(null)
  sessionRef.current = session

  const purgeLocalData = useCallback(
    async (userId: string | null) => {
      await queryClient.cancelQueries()
      queryClient.clear()
      if (userId) await clearUserLocalData(userId)
      await clearPrivateCaches()
    },
    [queryClient],
  )

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return

    let active = true
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return
        setSession(data.session ?? null)
        setStatus(data.session ? 'authenticated' : 'unauthenticated')
      })
      .catch(() => {
        if (!active) return
        setSession(null)
        setStatus('unauthenticated')
      })

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      // Keep this callback synchronous; Supabase warns against awaiting other
      // auth calls inside it. Cleanup happens in the effect below.
      setSession(nextSession)
      setStatus(nextSession ? 'authenticated' : 'unauthenticated')
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  // When the signed-in identity changes or disappears, wipe every trace of the
  // previous user's cached server data and local drafts on this device.
  const currentUserId = session?.user.id ?? null
  useEffect(() => {
    if (status === 'loading' || status === 'unconfigured') return
    const previous = previousUserIdRef.current
    if (previous && previous !== currentUserId) {
      void purgeLocalData(previous)
    }
    if (previous && !currentUserId) {
      // Also drop anything keyed without a user context.
      queryClient.clear()
    }
    previousUserIdRef.current = currentUserId
  }, [currentUserId, status, purgeLocalData, queryClient])

  const signOut = useCallback(async () => {
    const uid = sessionRef.current?.user.id ?? null
    try {
      await signOutCurrentDevice()
    } finally {
      setSession(null)
      setStatus('unauthenticated')
      previousUserIdRef.current = null
      await purgeLocalData(uid)
    }
  }, [purgeLocalData])

  const completeAccountDeletion = useCallback(async () => {
    const uid = sessionRef.current?.user.id ?? null
    try {
      await supabase?.auth.signOut({ scope: 'local' })
    } catch {
      // The auth user may already be gone; local cleanup still proceeds.
    }
    setSession(null)
    setStatus('unauthenticated')
    previousUserIdRef.current = null
    await purgeLocalData(uid)
  }, [purgeLocalData])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      user: session?.user ?? null,
      signOut,
      completeAccountDeletion,
    }),
    [status, session, signOut, completeAccountDeletion],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
