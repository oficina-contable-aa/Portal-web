import { useEffect, useMemo, useState } from 'react'
import StatusChip from '../../../components/StatusChip'
import Icono from '../../../components/Icono'
import { CONFIG } from '../../../config'
import { supabase } from '../../../lib/supabase'
import { abrirDocumento, formatoBytes, sePuedeVer } from '../../../lib/storage'
import { fechaHora, fechaSola, type Carpeta } from './tipos'

type Fila = {
  id: string; client_id: string; title: string; category: string; period_label: string | null
  file_name: string | null; created_at: string
  profiles: { company_name: string | null } | { company_name: string | null }[] | null
}
const nombreDe = (p: Fila['profiles']) => (Array.isArray(p) ? p[0]?.company_name : p?.company_name) ?? '—'

type Props = { carpetas: Carpeta[]; cargando: boolean; onAbrir: (id: string) => void }

// Vista raíz: todas las carpetas de clientes, archivos recientes y búsqueda global.
export default function CarpetasClientes({ carpetas, cargando, onAbrir }: Props) {
  const [busqueda, setBusqueda] = useState('')
  const [vista, setVista] = useState<'cuadricula' | 'lista'>('cuadricula')
  const [orden, setOrden] = useState<'nombre' | 'reciente' | 'tamano'>('nombre')
  const [verArchivados, setVerArchivados] = useState(false)
  const [recientes, setRecientes] = useState<Fila[]>([])
  const [resultados, setResultados] = useState<Fila[]>([])
  const [buscando, setBuscando] = useState(false)
  const [error, setError] = useState('')

  const SELECT = 'id,client_id,title,category,period_label,file_name,created_at,profiles(company_name)'

  useEffect(() => {
    supabase.from('documents').select(SELECT).order('created_at', { ascending: false }).limit(8)
      .then(({ data }) => setRecientes((data as unknown as Fila[]) ?? []))
  }, [])

  // Búsqueda de archivos en todos los clientes (con una pequeña espera mientras se escribe)
  useEffect(() => {
    const q = busqueda.trim().replace(/[,()*%]/g, ' ').trim()
    if (q.length < 2) { setResultados([]); setBuscando(false); return }
    setBuscando(true)
    const t = setTimeout(async () => {
      const like = `%${q}%`
      const { data } = await supabase.from('documents').select(SELECT)
        .or(`title.ilike.${like},file_name.ilike.${like},period_label.ilike.${like},category.ilike.${like}`)
        .order('created_at', { ascending: false }).limit(50)
      setResultados((data as unknown as Fila[]) ?? [])
      setBuscando(false)
    }, 300)
    return () => clearTimeout(t)
  }, [busqueda])

  const totales = useMemo(() => {
    const vivos = carpetas.filter((c) => !c.archived)
    return {
      clientes: vivos.length,
      archivos: carpetas.reduce((s, c) => s + c.file_count, 0),
      bytes: carpetas.reduce((s, c) => s + c.total_bytes, 0),
    }
  }, [carpetas])
  const cuotaGB = Number((CONFIG as { cuotaGB?: number }).cuotaGB) || 1
const cuota = cuotaGB * 1024 ** 3
const pct =
  cuota > 0
    ? Math.min(100, Math.max(0, Math.round((totales.bytes / cuota) * 100)))
    : 0

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    const lista = carpetas.filter((c) => c.archived === verArchivados &&
      (!q || `${c.company_name} ${c.rif}`.toLowerCase().includes(q)))
    return lista.sort((a, b) =>
      orden === 'nombre' ? (a.company_name ?? '').localeCompare(b.company_name ?? '')
      : orden === 'tamano' ? b.total_bytes - a.total_bytes
      : (b.last_upload_at ?? '').localeCompare(a.last_upload_at ?? ''))
  }, [carpetas, busqueda, verArchivados, orden])

  const accion = async (id: string, modo: 'ver' | 'descargar') => {
    setError('')
    const e = await abrirDocumento(id, modo)
    if (e) setError(e)
  }

  const tabla = (filas: Fila[]) => (
    <div className="tabla-wrap">
      <table>
        <thead><tr><th>Archivo</th><th>Cliente</th><th>Período</th><th>Subido</th><th /></tr></thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.id}>
              <td>{f.title}<br /><span className="mu" style={{ fontSize: '.85rem' }}>{f.category}</span></td>
              <td><button className="miga" onClick={() => onAbrir(f.client_id)}>{nombreDe(f.profiles)}</button></td>
              <td className="mu">{f.period_label ?? '—'}</td>
              <td className="mu">{fechaHora(f.created_at)}</td>
              <td>
                <div className="fila">
                  {sePuedeVer(f.file_name) && <button className="btn btn-sec btn-chico" onClick={() => accion(f.id, 'ver')}>Ver</button>}
                  <button className="btn btn-chico" onClick={() => accion(f.id, 'descargar')}>Descargar</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  return (
    <>
      <div className="resumen">
        <div className="tarjeta"><span className="mu">Clientes</span><strong>{totales.clientes}</strong></div>
        <div className="tarjeta"><span className="mu">Archivos</span><strong>{totales.archivos}</strong></div>
        <div className="tarjeta">
          <span className="mu">Almacenamiento usado</span>
          <strong>{formatoBytes(totales.bytes)}</strong>
          <div className="barra-uso" role="img" aria-label={`${pct}% de ${CONFIG.cuotaGB} GB`}><span style={{ width: `${pct}%` }} className={pct >= 80 ? 'alto' : ''} /></div>
          <span className="mu" style={{ fontSize: '.85rem' }}>{pct}% de {CONFIG.cuotaGB} GB{pct >= 80 ? ' · considera pasar a Supabase Pro' : ''}</span>
        </div>
      </div>

      <div className="fila" style={{ margin: '8px 0 16px' }}>
        <div style={{ flex: '1 1 280px' }}>
          <label htmlFor="buscar-archivos" className="sr">Buscar clientes o archivos</label>
          <input id="buscar-archivos" type="search" placeholder="Buscar clientes o archivos (nombre, período, categoría)"
            value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </div>
        <div>
          <label htmlFor="orden" className="sr">Ordenar carpetas</label>
          <select id="orden" value={orden} onChange={(e) => setOrden(e.target.value as typeof orden)}>
            <option value="nombre">Ordenar por nombre</option>
            <option value="reciente">Ordenar por último archivo</option>
            <option value="tamano">Ordenar por tamaño</option>
          </select>
        </div>
        <button className="btn btn-sec" aria-pressed={vista === 'lista'} onClick={() => setVista(vista === 'lista' ? 'cuadricula' : 'lista')}>
          {vista === 'lista' ? 'Ver como tarjetas' : 'Ver como lista'}
        </button>
        <button className="btn btn-sec" aria-pressed={verArchivados} onClick={() => setVerArchivados(!verArchivados)}>
          {verArchivados ? 'Ver clientes activos' : 'Ver archivados'}
        </button>
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      {busqueda.trim().length >= 2 && (
        <section aria-label="Archivos encontrados" style={{ marginBottom: 28 }}>
          <h2 style={{ fontSize: '1.6rem', marginBottom: 8 }}>Archivos encontrados</h2>
          <div className="tarjeta" style={{ padding: '8px 16px' }}>
            {buscando ? <p className="mu" style={{ padding: 12 }}>Buscando…</p>
              : resultados.length === 0 ? <p className="mu" style={{ padding: 12 }}>No hay archivos que coincidan.</p>
              : tabla(resultados)}
          </div>
        </section>
      )}

      <section aria-label="Carpetas de clientes">
        <h2 style={{ fontSize: '1.6rem', marginBottom: 12 }}>{verArchivados ? 'Clientes archivados' : 'Carpetas de clientes'}</h2>
        {cargando && <p className="mu">Cargando…</p>}
        {!cargando && visibles.length === 0 && <div className="tarjeta"><p className="mu">No hay carpetas que mostrar.</p></div>}

        {vista === 'cuadricula' ? (
          <div className="carpetas">
            {visibles.map((c) => (
              <button key={c.client_id} className="carpeta" onClick={() => onAbrir(c.client_id)}>
                <Icono nombre="archivo" tam={40} />
                <strong>{c.company_name}</strong>
                <span className="mu">{c.file_count} {c.file_count === 1 ? 'archivo' : 'archivos'} · {formatoBytes(c.total_bytes)}</span>
                <span className="mu" style={{ fontSize: '.85rem' }}>{c.last_upload_at ? `Último: ${fechaSola(c.last_upload_at)}` : 'Sin archivos todavía'}</span>
                <span><StatusChip status={c.status} /></span>
              </button>
            ))}
          </div>
        ) : (
          <div className="tarjeta" style={{ padding: '8px 16px' }}>
            <div className="tabla-wrap">
              <table>
                <thead><tr><th>Cliente</th><th>Archivos</th><th>Tamaño</th><th>Último archivo</th><th>Estatus</th></tr></thead>
                <tbody>
                  {visibles.map((c) => (
                    <tr key={c.client_id}>
                      <td><button className="miga" onClick={() => onAbrir(c.client_id)}>{c.company_name}</button></td>
                      <td>{c.file_count}</td><td className="mu">{formatoBytes(c.total_bytes)}</td>
                      <td className="mu">{fechaSola(c.last_upload_at)}</td><td><StatusChip status={c.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {busqueda.trim().length < 2 && recientes.length > 0 && (
        <section aria-label="Subidos recientemente" style={{ marginTop: 32 }}>
          <h2 style={{ fontSize: '1.6rem', marginBottom: 8 }}>Subidos recientemente</h2>
          <div className="tarjeta" style={{ padding: '8px 16px' }}>{tabla(recientes)}</div>
        </section>
      )}
    </>
  )
}
