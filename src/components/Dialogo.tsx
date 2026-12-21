import { useEffect, useId, useRef, type ReactNode } from 'react'

// Ventana modal accesible (usa el elemento <dialog> del navegador) para formularios dentro de una ventana.
export default function Dialogo({ abierto, titulo, onCerrar, children }: {
  abierto: boolean; titulo: string; onCerrar: () => void; children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (abierto && !d.open) d.showModal()
    if (!abierto && d.open) d.close()
  }, [abierto])
  return (
    <dialog ref={ref} className="dialogo" onClose={onCerrar} aria-labelledby={id}>
      <h2 id={id} style={{ fontSize: '1.7rem', marginBottom: 12 }}>{titulo}</h2>
      {abierto && children}
    </dialog>
  )
}
