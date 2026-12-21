// Tipos y utilidades para los formularios configurables de la Fase 2.
export type TipoCampo = 'number' | 'text' | 'textarea' | 'date' | 'select' | 'checkbox'

export type Campo = {
  key: string
  label: string
  type: TipoCampo
  required?: boolean
  options?: string[]
  help?: string
}

// Lo que escribe la persona (los números se guardan como texto y el servidor los convierte).
export type Respuestas = Record<string, string | boolean>

export const TIPOS_CAMPO: { valor: TipoCampo; nombre: string }[] = [
  { valor: 'number', nombre: 'Número' },
  { valor: 'text', nombre: 'Texto corto' },
  { valor: 'textarea', nombre: 'Texto largo' },
  { valor: 'date', nombre: 'Fecha' },
  { valor: 'select', nombre: 'Lista de opciones' },
  { valor: 'checkbox', nombre: 'Casilla (sí / no)' },
]

// "Ingresos del período" -> "ingresos_del_periodo"
export const slug = (t: string) =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'campo'

// Texto legible de una respuesta (para tablas y exportaciones).
export function textoRespuesta(campo: Campo | undefined, valor: unknown): string {
  if (valor === undefined || valor === null || valor === '') return '—'
  if (campo?.type === 'checkbox' || typeof valor === 'boolean') return valor ? 'Sí' : 'No'
  return String(valor)
}

// Convierte las respuestas guardadas (números, booleanos) en valores para el formulario.
export function aValoresDeFormulario(answers: Record<string, unknown> | null | undefined): Respuestas {
  const out: Respuestas = {}
  for (const [k, v] of Object.entries(answers ?? {})) out[k] = typeof v === 'boolean' ? v : String(v ?? '')
  return out
}
