import type { Estatus } from '../../../config'

// Una "carpeta" = un cliente
export type Carpeta = {
  client_id: string
  company_name: string | null
  rif: string | null
  status: Estatus
  archived: boolean
  file_count: number
  total_bytes: number
  last_upload_at: string | null
}

// Un archivo dentro de la carpeta de un cliente
export type Doc = {
  id: string
  client_id: string
  title: string
  category: string
  period_label: string | null
  file_name: string | null
  file_path: string
  size_bytes: number | null
  created_at: string
}

export const fechaHora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' }) : '—'
export const fechaSola = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-VE', { dateStyle: 'medium' }) : '—'
