import { estadoVencimiento, type EstadoVenc } from '../lib/fiscal'

export type EstadoPeriodo = 'pending' | 'ready' | 'overdue' | string

const ESTADOS_PERIODO: Record<string, { label: string; clase: string }> = {
  pending: { label: 'Pendiente', clase: 'chip-pendiente' },
  ready: { label: 'Listo', clase: 'chip-listo' },
  overdue: { label: 'Vencido', clase: 'chip-vencido' },
}

// Semáforo del estado de un período.
export function EstadoChip({ estado }: { estado: EstadoPeriodo }) {
  const e = ESTADOS_PERIODO[estado] ?? ESTADOS_PERIODO.pending
  return <span className={`chip ${e.clase}`}>{e.label}</span>
}

// Aviso de vencimiento (informativo).
export function VencimientoChip({
  fecha,
  estado,
}: {
  fecha: string | null | undefined
  estado: EstadoPeriodo
}) {
  const v: EstadoVenc | null = estadoVencimiento(fecha, estado === 'ready')
  if (!v) return <span className="mu">—</span>

  const claseExtra = v.clase ? ` ${v.clase}` : ''
  const estilo = v.clase ? undefined : { background: 'transparent', padding: 0 }

  return (
    <span className={`chip${claseExtra}`} style={estilo}>
      {v.texto}
    </span>
  )
}
