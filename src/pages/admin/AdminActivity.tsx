import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { descargarCSV } from '../../lib/csv'

type Evento = {
  id: string; created_at: string; actor_email: string | null; action: string
  target_name: string | null; details: Record<string, string> | null
}

const ACCIONES: Record<string, string> = {
  status_change: 'Cambio de estatus',
  create_client: 'Cliente creado',
  archive_client: 'Cliente archivado',
  unarchive_client: 'Cliente restaurado',
  delete_client: 'Cliente eliminado',
}
const ESTADOS: Record<string, string> = { active: 'Activo', payment_notice: 'Aviso de pago pendiente', suspended: 'Suspendido' }
const fechaHora = (iso: string) => new Date(iso).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })
const detalle = (e: Evento) => e.action === 'status_change' && e.details
  ? `${ESTADOS[e.details.de] ?? e.details.de} → ${ESTADOS[e.details.a] ?? e.details.a}` : (e.details?.email ?? '')

// Registro de quién cambió, archivó o eliminó qué (solo lectura).
export default function AdminActivity() {
  const [eventos, setEventos] = useState<Evento[]>([])
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    supabase.from('audit_log').select('id,created_at,actor_email,action,target_name,details')
      .order('created_at', { ascending: false }).limit(200)
      .then(({ data }) => { setEventos((data as Evento[]) ?? []); setCargando(false) })
  }, [])

  const exportar = () => descargarCSV('actividad.csv', [
    ['Fecha', 'Administrador', 'Acción', 'Cliente', 'Detalle'],
    ...eventos.map((e) => [fechaHora(e.created_at), e.actor_email, ACCIONES[e.action] ?? e.action, e.target_name, detalle(e)]),
  ])

  return (
    <>
      <div className="fila" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <h1 style={{ fontSize: '2.6rem' }}>Actividad</h1>
        <button className="btn btn-sec" onClick={exportar} disabled={eventos.length === 0}>Exportar a Excel (CSV)</button>
      </div>
      <p className="mu">Últimos 200 cambios hechos por los administradores. Sirve como constancia.</p>
      <div className="tarjeta" style={{ padding: '8px 16px', marginTop: 16 }}>
        <div className="tabla-wrap">
          <table>
            <thead><tr><th>Fecha</th><th>Administrador</th><th>Acción</th><th>Cliente</th><th>Detalle</th></tr></thead>
            <tbody>
              {cargando && <tr><td colSpan={5} className="mu">Cargando…</td></tr>}
              {!cargando && eventos.length === 0 && <tr><td colSpan={5} className="mu">Todavía no hay actividad registrada.</td></tr>}
              {eventos.map((e) => (
                <tr key={e.id}>
                  <td>{fechaHora(e.created_at)}</td>
                  <td className="mu">{e.actor_email ?? '—'}</td>
                  <td>{ACCIONES[e.action] ?? e.action}</td>
                  <td>{e.target_name ?? '—'}</td>
                  <td className="mu">{detalle(e)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
