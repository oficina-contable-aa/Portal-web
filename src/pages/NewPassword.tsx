import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'

// Se usa tanto para recuperar la contraseña como para la primera vez (invitación).
export default function NewPassword() {
  const { session, cargando } = useAuth()
  const navegar = useNavigate()
  const [clave, setClave] = useState('')
  const [repetir, setRepetir] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (clave.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.')
    if (clave !== repetir) return setError('Las contraseñas no coinciden.')
    setGuardando(true)
    const { error } = await supabase.auth.updateUser({ password: clave })
    setGuardando(false)
    if (error) return setError('No se pudo guardar la contraseña. Solicita un enlace nuevo.')
    navegar('/portal', { replace: true })
  }

  return (
    <>
      <header className="contenedor barra"><Logo /></header>
      <main className="contenedor">
        {!cargando && !session ? (
          <div className="tarjeta formulario">
            <h1 style={{ fontSize: '2.4rem' }}>Enlace no válido</h1>
            <p className="mu" style={{ margin: '12px 0 20px' }}>El enlace venció o ya fue usado. Solicita uno nuevo.</p>
            <Link className="btn" to="/olvide-contrasena">Solicitar enlace</Link>
          </div>
        ) : (
          <form className="tarjeta formulario" onSubmit={guardar}>
            <h1 style={{ fontSize: '2.4rem' }}>Crea tu contraseña</h1>
            <div className="campo">
              <label htmlFor="clave">Contraseña nueva (mínimo 8 caracteres)</label>
              <input id="clave" type="password" autoComplete="new-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
            </div>
            <div className="campo">
              <label htmlFor="repetir">Repite la contraseña</label>
              <input id="repetir" type="password" autoComplete="new-password" required value={repetir} onChange={(e) => setRepetir(e.target.value)} />
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn" style={{ width: '100%', marginTop: 24 }} disabled={guardando || cargando}>
              {guardando ? 'Guardando…' : 'Guardar contraseña'}
            </button>
          </form>
        )}
      </main>
    </>
  )
}
