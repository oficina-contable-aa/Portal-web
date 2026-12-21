// Utilidades de fechas y vencimientos (informativas: la oficina verifica con el calendario oficial).
export const aFecha = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const fechaCorta = (iso: string | null | undefined) =>
  iso ? aFecha(iso).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'

// Días que faltan para una fecha (negativo = ya pasó). null si no hay fecha.
export function diasPara(iso: string | null | undefined): number | null {
  if (!iso) return null
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  return Math.round((aFecha(iso).getTime() - hoy.getTime()) / 86400000)
}

export type EstadoVenc = { texto: string; clase: '' | 'ok' | 'wa' | 'su'; urgente: boolean }

// Semáforo de vencimiento. Si la declaración ya está lista, se considera cumplido.
export function estadoVencimiento(fecha: string | null | undefined, cumplido: boolean): EstadoVenc | null {
  if (!fecha) return null
  if (cumplido) return { texto: 'Cumplido', clase: 'ok', urgente: false }
  const d = diasPara(fecha)!
  if (d < 0) return { texto: `Vencido hace ${-d} ${-d === 1 ? 'día' : 'días'}`, clase: 'su', urgente: true }
  if (d === 0) return { texto: 'Vence hoy', clase: 'wa', urgente: true }
  if (d <= 3) return { texto: `Vence en ${d} ${d === 1 ? 'día' : 'días'}`, clase: 'wa', urgente: true }
  return { texto: `Vence el ${fechaCorta(fecha)}`, clase: '', urgente: false }
}

// Último dígito del RIF (ej. "J-12345678-9" -> "9"). null si no hay.
export const ultimoDigitoRif = (rif: string | null | undefined): number | null => {
  const m = (rif ?? '').match(/(\d)\D*$/)
  return m ? Number(m[1]) : null
}

export type Vencimiento = { id: string; obligation: string; taxpayer_type: string | null; rif_last_digit: number | null; period_label: string | null; due_date: string; notes: string | null }

// Elige del calendario la fecha que aplica a un cliente en un período:
// primero la de su último dígito de RIF, si no, la general (sin dígito). Si no hay, null.
export function vencimientoPara(calendario: Vencimiento[], periodo: string, rif: string | null | undefined): string | null {
  const delPeriodo = calendario.filter((v) => (v.period_label ?? '').trim().toLowerCase() === periodo.trim().toLowerCase())
  const digito = ultimoDigitoRif(rif)
  const exacta = digito !== null ? delPeriodo.filter((v) => v.rif_last_digit === digito) : []
  const general = delPeriodo.filter((v) => v.rif_last_digit === null)
  const lista = (exacta.length ? exacta : general).map((v) => v.due_date).sort()
  return lista[0] ?? null
}
