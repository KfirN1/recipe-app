import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

interface AuthState {
  session: Session | null
  loading: boolean
  error: string | null
}

const AuthContext = createContext<AuthState>({ session: null, loading: true, error: null })

/**
 * No login screen: on first open we create an anonymous account and keep it on this device.
 * Users can later attach an email in Settings to back it up (anonymous -> permanent user).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: true, error: null })

  useEffect(() => {
    let cancelled = false

    async function init() {
      const { data } = await supabase.auth.getSession()
      if (data.session) {
        if (!cancelled) setState({ session: data.session, loading: false, error: null })
        return
      }
      const res = await supabase.auth.signInAnonymously()
      if (cancelled) return
      setState({ session: res.data.session, loading: false, error: res.error?.message ?? null })
    }
    init()

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setState((s) => ({ ...s, session }))
    })
    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [])

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
export const useUserId = () => useAuth().session?.user.id ?? null
