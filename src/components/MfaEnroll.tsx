import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

type Pendiente = { id: string; qr: string; secreto: string }

// Registra un dispositivo nuevo: se escanea un QR con la app y se confirma con un código.
export default function MfaEnroll({ onListo }: { onListo: () => void }) {
  const [pendiente, setPendiente] = useState<Pendiente | null>(null)
  const [codigo, setCodigo] = useState('')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const iniciar = async () => {
    setError(''); setOcupado(true)
    // Limpia intentos anteriores que quedaron sin confirmar.
    const { data: lista } = await supabase.auth.mfa.listFactors()
    for (const f of lista?.all ?? []) {
      if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id })
    }
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp', friendlyName: `Dispositivo ${new Date().toLocaleString('es-VE')}`,
    })
    setOcupado(false)
    if (error || !data) return setError('No se pudo iniciar el registro. Intenta de nuevo.')
    setPendiente({ id: data.id, qr: data.totp.qr_code, secreto: data.totp.secret })
  }

  const confirmar = async (e: FormEvent) => {
    e.preventDefault()
    if (!pendiente) return
    setError(''); setOcupado(true)
    const { data: reto, error: errReto } = await supabase.auth.mfa.challenge({ factorId: pendiente.id })
    if (errReto || !reto) { setOcupado(false); return setError('No se pudo verificar. Intenta de nuevo.') }
    const { error: errVerif } = await supabase.auth.mfa.verify({ factorId: pendiente.id, challengeId: reto.id, code: codigo.trim() })
    setOcupado(false)
    if (errVerif) return setError('Código incorrecto. Revisa la hora de tu teléfono e intenta de nuevo.')
    setPendiente(null); setCodigo('')
    onListo()
  }

  if (!pendiente) {
    return (
      <div>
        <p className="mu">Necesitarás una aplicación de autenticación en tu teléfono (Google Authenticator, Authy, Bitwarden u otra).</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" style={{ marginTop: 20 }} onClick={iniciar} disabled={ocupado}>
          {ocupado ? 'Preparando…' : 'Registrar un dispositivo'}
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={confirmar}>
      <ol className="mu" style={{ paddingLeft: 20, margin: '0 0 16px' }}>
        <li>Abre tu aplicación de autenticación y elige "agregar cuenta".</li>
        <li>Escanea este código QR.</li>
        <li>Escribe abajo el código de 6 dígitos que aparece.</li>
      </ol>
      <img src={pendiente.qr} alt="Código QR para la aplicación de autenticación" width={200} height={200}
        style={{ background: '#fff', borderRadius: 12, padding: 8 }} />
      <p className="mu" style={{ marginTop: 12, fontSize: '.9rem' }}>
        ¿No puedes escanear? Escribe esta clave a mano: <code>{pendiente.secreto}</code>
      </p>
      <div className="campo">
        <label htmlFor="codigo-reg">Código de 6 dígitos</label>
        <input id="codigo-reg" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required
          value={codigo} onChange={(e) => setCodigo(e.target.value)} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" style={{ marginTop: 20 }} disabled={ocupado}>{ocupado ? 'Confirmando…' : 'Confirmar dispositivo'}</button>
    </form>
  )
}
