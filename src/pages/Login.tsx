import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import Pie from '../components/Pie'
import LogoGrande from '../components/LogoGrande'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'

export default function Login() {
  const { session } = useAuth()
  const navegar = useNavigate()
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  if (session) return <Navigate to="/portal" replace />

  const entrar = async (e: FormEvent) => {
    e.preventDefault()
    setError(''); setEnviando(true)
    const { error } = await supabase.auth.signInWithPassword({ email: correo.trim(), password: clave })
    setEnviando(false)
    if (error) {
      setError(error.message.toLowerCase().includes('invalid')
        ? 'Correo o contraseña incorrectos.'
        : 'No se pudo iniciar sesión. Intenta de nuevo.')
      return
    }
    navegar('/portal', { replace: true }) // si es administrador, la ruta lo lleva a /admin
  }

  return (
    <>
      <header className="contenedor barra">
        <Logo />
        <div className="acciones"><ThemeToggle /><Link className="btn btn-sec" to="/">Volver al sitio</Link></div>
      </header>
      <main className="contenedor">
        <form className="tarjeta formulario" onSubmit={entrar}>
          <div style={{ display: 'grid', justifyItems: 'center', padding: '8px 0 20px' }}><LogoGrande ancho={180} /></div>
          <h1 style={{ fontSize: '2.4rem' }}>Acceso para clientes</h1>
          <p className="mu" style={{ marginTop: 8 }}>Ingresa para descargar tus documentos.</p>
          <div className="campo">
            <label htmlFor="correo">Correo electrónico</label>
            <input id="correo" type="email" autoComplete="username" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="clave">Contraseña</label>
            <input id="clave" type="password" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" style={{ width: '100%', marginTop: 24 }} disabled={enviando}>
            {enviando ? 'Ingresando…' : 'Ingresar'}
          </button>
          <p style={{ textAlign: 'center', marginTop: 16 }}><Link to="/olvide-contrasena">¿Olvidaste tu contraseña?</Link></p>
        </form>
      </main>
      <Pie />
    </>
  )
}
