import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

// Pide el código de 6 dígitos de la app de autenticación (segundo paso del inicio de sesión).
export default function MfaChallenge({ onListo }: { onListo: () => void }) {
  const [codigo, setCodigo] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const verificar = async (e: FormEvent) => {
    e.preventDefault()
    setError(''); setEnviando(true)
    const { data: factores } = await supabase.auth.mfa.listFactors()
    const factor = factores?.totp?.[0]
    if (!factor) { setEnviando(false); return setError('No se encontró un dispositivo registrado.') }
    const { data: reto, error: errReto } = await supabase.auth.mfa.challenge({ factorId: factor.id })
    if (errReto || !reto) { setEnviando(false); return setError('No se pudo iniciar la verificación. Intenta de nuevo.') }
    const { error: errVerif } = await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: reto.id, code: codigo.trim() })
    setEnviando(false)
    if (errVerif) return setError('Código incorrecto o vencido. Intenta de nuevo.')
    onListo()
  }

  return (
    <form onSubmit={verificar}>
      <p className="mu">Abre tu aplicación de autenticación (Google Authenticator, Authy u otra) y escribe el código de 6 dígitos.</p>
      <div className="campo">
        <label htmlFor="codigo">Código de verificación</label>
        <input id="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required
          value={codigo} onChange={(e) => setCodigo(e.target.value)} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" style={{ width: '100%', marginTop: 24 }} disabled={enviando}>
        {enviando ? 'Verificando…' : 'Verificar'}
      </button>
    </form>
  )
}
