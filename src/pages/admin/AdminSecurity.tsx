import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import MfaEnroll from '../../components/MfaEnroll'

type Factor = { id: string; friendly_name?: string; created_at: string }

// Verificación en dos pasos de la cuenta del administrador.
export default function AdminSecurity() {
  const [factores, setFactores] = useState<Factor[]>([])
  const [mensaje, setMensaje] = useState('')

  const cargar = useCallback(async () => {
    const { data } = await supabase.auth.mfa.listFactors()
    setFactores((data?.totp as Factor[]) ?? [])
  }, [])
  useEffect(() => { cargar() }, [cargar])

  const quitar = async (f: Factor) => {
    if (factores.length === 1 &&
      !window.confirm('Es tu único dispositivo. Si lo quitas, tu cuenta quedará sin verificación en dos pasos. ¿Continuar?')) return
    if (!window.confirm('¿Quitar este dispositivo?')) return
    const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id })
    setMensaje(error ? 'No se pudo quitar el dispositivo.' : 'Dispositivo quitado.')
    cargar()
  }

  return (
    <>
      <h1 style={{ fontSize: '2.6rem', marginBottom: 16 }}>Seguridad de tu cuenta</h1>
      <div className="tarjeta">
        <h2 style={{ fontSize: '1.9rem' }}>Verificación en dos pasos</h2>
        <p className="mu" style={{ margin: '8px 0 16px' }}>
          Además de la contraseña, se pide un código de 6 dígitos de tu teléfono. Así, aunque alguien robe tu contraseña, no puede entrar.
        </p>

        {factores.length === 0
          ? <p className="error">Aún no tienes ningún dispositivo registrado.</p>
          : (
            <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 16px' }}>
              {factores.map((f) => (
                <li key={f.id} className="fila" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--ln)' }}>
                  <span>{f.friendly_name ?? 'Dispositivo'} <span className="mu">· registrado el {new Date(f.created_at).toLocaleDateString('es-VE')}</span></span>
                  <button className="btn btn-sec btn-chico" onClick={() => quitar(f)}>Quitar</button>
                </li>
              ))}
            </ul>
          )}
        {mensaje && <p className="exito" role="status">{mensaje}</p>}

        <h3 style={{ fontSize: '1.5rem', margin: '24px 0 8px' }}>{factores.length === 0 ? 'Registrar mi teléfono' : 'Agregar otro dispositivo'}</h3>
        <p className="mu" style={{ marginBottom: 12 }}>
          Recomendado: registra un segundo dispositivo por si pierdes el primero.
        </p>
        <MfaEnroll onListo={cargar} />
      </div>
    </>
  )
}
