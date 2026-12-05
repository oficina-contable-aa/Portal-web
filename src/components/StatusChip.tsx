import { ESTATUS, type Estatus } from '../config'

export default function StatusChip({ status }: { status: Estatus }) {
  const e = ESTATUS[status] ?? ESTATUS.active
  return <span className={`chip ${e.clase}`}>{e.label}</span>
}
