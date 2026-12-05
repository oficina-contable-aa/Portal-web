import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { CONFIG } from '../config'
import Logo from './Logo'
import MfaChallenge from './MfaChallenge'
import MfaEnroll from './MfaEnroll'

type Nivel = { actual: string | null; siguiente: string | null }

function Pantalla({ titulo, children }: { titulo: string; children: ReactNode }) {
  const { salir } = useAuth()
  return (
    <>
      <header className="contenedor barra">
        <Logo />
        <button className="btn btn-sec" onClick={salir}>Salir</button>
      </header>
      <main className="contenedor">
        <div className="tarjeta formulario">
          <h1 style={{ fontSize: '2.2rem', marginBottom: 12 }}>{titulo}</h1>
          {children}
        </div>
      </main>
    </>
  )
}

// Protege una ruta: exige sesión y el rol correcto.
// Para administradores, además aplica la verificación en dos pasos.
export default function Guard({ rol, children }: { rol: 'admin' | 'client'; children: ReactNode }) {
  const { session, perfil, cargando, salir } = useAuth()
  const [nivel, setNivel] = useState<Nivel | null>(null)

  const revisarNivel = useCallback(async () => {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    setNivel({ actual: data?.currentLevel ?? null, siguiente: data?.nextLevel ?? null })
  }, [])
  useEffect(() => { if (session && rol === 'admin') revisarNivel() }, [session, rol, revisarNivel])

  if (cargando) return <p className="centro" role="status">Cargando…</p>
  if (!session) return <Navigate to="/ingresar" replace />
  if (!perfil) {
    return (
      <div className="centro">
        <p>Tu cuenta aún no tiene un perfil asignado. Comunícate con la oficina.</p>
        <button className="btn btn-sec" onClick={salir}>Salir</button>
      </div>
    )
  }
  if (perfil.archived) {
    return (
      <div className="centro">
        <p>Esta cuenta está desactivada. Comunícate con la oficina.</p>
        <button className="btn btn-sec" onClick={salir}>Salir</button>
      </div>
    )
  }
  if (perfil.role !== rol) return <Navigate to={perfil.role === 'admin' ? '/admin' : '/portal'} replace />

  if (rol === 'admin') {
    if (!nivel) return <p className="centro" role="status">Cargando…</p>
    if (nivel.siguiente === 'aal2' && nivel.actual !== 'aal2') {
      return <Pantalla titulo="Verificación en dos pasos"><MfaChallenge onListo={revisarNivel} /></Pantalla>
    }
    if (nivel.siguiente !== 'aal2' && CONFIG.exigir2FAadmin) {
      return (
        <Pantalla titulo="Activa la verificación en dos pasos">
          <MfaEnroll onListo={revisarNivel} />
        </Pantalla>
      )
    }
  }
  return <>{children}</>
}
