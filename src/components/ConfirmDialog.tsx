import { useEffect, useRef, useState } from 'react'

type Props = {
  abierto: boolean
  titulo: string
  texto: string
  botonTexto: string
  peligro?: boolean
  /** Si se indica, la persona debe escribir esta palabra para poder confirmar. */
  palabraConfirmar?: string
  onConfirmar: () => void
  onCancelar: () => void
}

// Ventana de confirmación accesible (usa el elemento <dialog> del navegador).
export default function ConfirmDialog({ abierto, titulo, texto, botonTexto, peligro, palabraConfirmar, onConfirmar, onCancelar }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [escrito, setEscrito] = useState('')

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (abierto && !d.open) { setEscrito(''); d.showModal() }
    if (!abierto && d.open) d.close()
  }, [abierto])

  const habilitado = !palabraConfirmar || escrito.trim().toLowerCase() === palabraConfirmar.trim().toLowerCase()

  return (
    <dialog ref={ref} className="dialogo" onClose={onCancelar} aria-labelledby="dlg-titulo">
      <h2 id="dlg-titulo" style={{ fontSize: '1.7rem' }}>{titulo}</h2>
      <p className="mu" style={{ margin: '12px 0' }}>{texto}</p>
      {palabraConfirmar && (
        <div className="campo">
          <label htmlFor="dlg-palabra">Para confirmar, escribe: <strong>{palabraConfirmar}</strong></label>
          <input id="dlg-palabra" value={escrito} onChange={(e) => setEscrito(e.target.value)} autoComplete="off" />
        </div>
      )}
      <div className="fila" style={{ marginTop: 24, justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-sec" onClick={onCancelar}>Cancelar</button>
        <button type="button" className={peligro ? 'btn btn-peligro' : 'btn'} disabled={!habilitado} onClick={onConfirmar}>
          {botonTexto}
        </button>
      </div>
    </dialog>
  )
}
