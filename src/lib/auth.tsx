import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { Estatus } from '../config'

export type Perfil = {
  id: string
  role: 'admin' | 'client'
  email: string | null
  company_name: string | null
  rif: string | null
  contact_name: string | null
  whatsapp: string | null
  status: Estatus
  archived: boolean
  privacy_accepted_at: string | null
}

type Contexto = {
  session: Session | null
  perfil: Perfil | null
  cargando: boolean
  salir: () => Promise<void>
  recargarPerfil: () => Promise<void>
}

const AuthContext = createContext<Contexto>({
  session: null, perfil: null, cargando: true, salir: async () => {}, recargarPerfil: async () => {},
})
export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [cargando, setCargando] = useState(true)

  // 1) Escuchar la sesión (inicio y cierre de sesión)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (!data.session) setCargando(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_evento, nueva) => {
      setSession(nueva)
      if (!nueva) { setPerfil(null); setCargando(false) }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  // 2) Cuando hay sesión, cargar el perfil (rol y estatus)
  const userId = session?.user.id
  useEffect(() => {
    if (!userId) return
    setCargando(true)
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle().then(({ data }) => {
      setPerfil((data as Perfil | null) ?? null)
      setCargando(false)
    })
  }, [userId])

  const salir = async () => { await supabase.auth.signOut() }
  const recargarPerfil = async () => {
    if (!userId) return
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    setPerfil((data as Perfil | null) ?? null)
  }

  return (
    <AuthContext.Provider value={{ session, perfil, cargando, salir, recargarPerfil }}>
      {children}
    </AuthContext.Provider>
  )
}
