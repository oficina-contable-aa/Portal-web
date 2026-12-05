import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { descargarCSV } from '../../lib/csv'

type Registro = {
  id: string
  downloaded_at: string
  profiles: { company_name: string | null } | null
  documents: { title: string; period_label: string | null } | null
}

const fechaHora = (iso: string) => new Date(iso).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })

export default function AdminDownloads() {
  const [filas, setFilas] = useState<Registro[]>([])
  const [cargando, setCargando] = useState(true)
  const [busqueda, setBusqueda] = useState('')

  useEffect(() => {
    supabase.from('download_logs')
      .select('id,downloaded_at,profiles(company_name),documents(title,period_label)')
      .order('downloaded_at', { ascending: false }).limit(500)
      .then(({ data }) => { setFilas((data as unknown as Registro[]) ?? []); setCargando(false) })
  }, [])

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return filas.filter((f) => !q || `${f.profiles?.company_name} ${f.documents?.title} ${f.documents?.period_label}`.toLowerCase().includes(q))
  }, [filas, busqueda])

  const exportar = () => descargarCSV('historial-descargas.csv', [
    ['Fecha', 'Cliente', 'Documento', 'Período'],
    ...visibles.map((f) => [fechaHora(f.downloaded_at), f.profiles?.company_name, f.documents?.title ?? 'Documento eliminado', f.documents?.period_label]),
  ])

  return (
    <>
      <div className="fila" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <h1 style={{ fontSize: '2.6rem' }}>Historial de descargas</h1>
        <button className="btn btn-sec" onClick={exportar} disabled={visibles.length === 0}>Exportar a Excel (CSV)</button>
      </div>
      <p className="mu">Últimas 500 descargas de clientes.</p>
      <div style={{ margin: '16px 0' }}>
        <label htmlFor="buscar-d" className="sr">Buscar en el historial</label>
        <input id="buscar-d" type="search" placeholder="Buscar por cliente, documento o período" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      </div>
      <div className="tarjeta" style={{ padding: '8px 16px' }}>
        <div className="tabla-wrap">
          <table>
            <thead><tr><th>Fecha</th><th>Cliente</th><th>Documento</th><th>Período</th></tr></thead>
            <tbody>
              {cargando && <tr><td colSpan={4} className="mu">Cargando…</td></tr>}
              {!cargando && visibles.length === 0 && <tr><td colSpan={4} className="mu">No hay descargas que mostrar.</td></tr>}
              {visibles.map((f) => (
                <tr key={f.id}>
                  <td>{fechaHora(f.downloaded_at)}</td>
                  <td>{f.profiles?.company_name ?? '—'}</td>
                  <td>{f.documents?.title ?? 'Documento eliminado'}</td>
                  <td className="mu">{f.documents?.period_label ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
