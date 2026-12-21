import { ESTADOS_PERIODO, type EstadoPeriodo } from '../config'
import { estadoVencimiento } from '../lib/fiscal'

// Semáforo del estado de un período.
export function EstadoChip({ estado }: { estado: EstadoPeriodo }) {
  const e = ESTADOS_PERIODO[estado] ?? ESTADOS_PERIODO.pending
  return <span className={`chip ${e.clase}`}>{e.label}</span>
}

// Aviso de vencimiento (informativo).
export function VencimientoChip({ fecha, estado }: { fecha: string | null; estado: EstadoPeriodo }) {
  const v = estadoVencimiento(fecha, estado === 'ready')
  if (!v) return <span className="mu">—</span>
  return <span className={`chip ${v.clase}`} style={v.clase ? undefined : { background: 'transparent', padding: 0 }}>{v.texto}</span>
}
