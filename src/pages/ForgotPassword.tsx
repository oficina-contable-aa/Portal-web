import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import Logo from '../components/Logo'
import { supabase } from '../lib/supabase'

export default function ForgotPassword() {
  const [correo, setCorreo] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [enviando, setEnviando] = useState(false)

const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    const base = import.meta.env.BASE_URL.endsWith('/')
      ? import.meta.env.BASE_URL
      : `${import.meta.env.BASE_URL}/`
    await supabase.auth.resetPasswordForEmail(correo.trim(), {
      redirectTo: `${window.location.origin}${base}#/nueva-contrasena`,
    })
    setEnviando(false)
    setEnviado(true) // siempre el mismo mensaje: no revela si el correo existe
  }

  return (
    <>
      <header className="contenedor barra"><Logo /></header>
      <main className="contenedor">
        <form className="tarjeta formulario" onSubmit={enviar}>
          <h1 style={{ fontSize: '2.4rem' }}>Recuperar contraseña</h1>
          {enviado ? (
            <p className="exito" role="status">
              Si el correo está registrado, te enviamos un enlace para crear una contraseña nueva. Revisa también la carpeta de spam.
            </p>
          ) : (
            <>
              <p className="mu" style={{ marginTop: 8 }}>Escribe tu correo y te enviaremos un enlace.</p>
              <div className="campo">
                <label htmlFor="correo">Correo electrónico</label>
                <input id="correo" type="email" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
              </div>
              <button className="btn" style={{ width: '100%', marginTop: 24 }} disabled={enviando}>
                {enviando ? 'Enviando…' : 'Enviar enlace'}
              </button>
            </>
          )}
          <p style={{ textAlign: 'center', marginTop: 16 }}><Link to="/ingresar">Volver al acceso</Link></p>
        </form>
      </main>
    </>
  )
}
