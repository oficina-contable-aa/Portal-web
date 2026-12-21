import { useCallback, useEffect, useMemo, useState } from 'react'
import StatusChip from '../../components/StatusChip'
import { useAuth, type Perfil } from '../../lib/auth'
import { mensajeDeFuncion, supabase } from '../../lib/supabase'

type Documento = { id: string; title: string; category: string; period_label: string | null; created_at: string }
type Descarga = { id: string; downloaded_at: string; documents: { title: string } | null }

const fecha = (iso: string) => new Date(iso).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })
const fechaCorta = (iso: string) => new Date(iso).toLocaleDateString('es-VE', { dateStyle: 'medium' })

// Pestaña "Mis documentos": lista, búsqueda y descarga segura.
export default function ClientDocuments({ perfil }: { perfil: Perfil }) {
  const { session } = useAuth()
  const [docs, setDocs] = useState<Documento[]>([])
  const [historial, setHistorial] = useState<Descarga[]>([])
  const [cargando, setCargando] = useState(true)
  const [mensaje, setMensaje] = useState('')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [categoria, setCategoria] = useState('Todas')
  const activo = perfil.status === 'active'

  const cargar = useCallback(async () => {
    const [d, h] = await Promise.all([
      supabase.from('documents').select('id,title,category,period_label,created_at').order('created_at', { ascending: false }),
      supabase.from('download_logs').select('id,downloaded_at,documents(title)')
        .eq('client_id', session!.user.id).order('downloaded_at', { ascending: false }).limit(5),
    ])
    setDocs((d.data as Documento[]) ?? [])
    setHistorial((h.data as unknown as Descarga[]) ?? [])
    setCargando(false)
  }, [session])

  useEffect(() => { cargar() }, [cargar])

  const categorias = useMemo(() => ['Todas', ...Array.from(new Set(docs.map((d) => d.category)))], [docs])
  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return docs.filter((d) =>
      (categoria === 'Todas' || d.category === categoria) &&
      (!q || `${d.title} ${d.category} ${d.period_label ?? ''}`.toLowerCase().includes(q)))
  }, [docs, busqueda, categoria])

  const descargar = async (id: string) => {
    setMensaje(''); setOcupado(id)
    const { data, error } = await supabase.functions.invoke('download-document', { body: { documentId: id } })
    setOcupado(null)
    if (error || !data?.url) {
      return setMensaje(await mensajeDeFuncion(error, 'No se pudo descargar. Intenta de nuevo.'))
    }
    window.location.assign(data.url)
    setTimeout(cargar, 1500) // refresca el historial
  }

  return (
    <>
      <h1 style={{ fontSize: '2.8rem', margin: '8px 0 16px' }}>Mis documentos</h1>

      <div className="resumen">
        <div className="tarjeta"><span className="mu">Documentos disponibles</span><strong>{cargando ? '…' : docs.length}</strong></div>
        <div className="tarjeta"><span className="mu">Último documento</span><strong>{docs[0] ? fechaCorta(docs[0].created_at) : '—'}</strong></div>
        <div className="tarjeta"><span className="mu">Estado de tu cuenta</span><StatusChip status={perfil.status} /></div>
      </div>

      {mensaje && <p className="error" role="alert">{mensaje}</p>}

      <div className="portal-grid">
        <div>
          <div className="fila" style={{ marginBottom: 12 }}>
            <div style={{ flex: '1 1 240px' }}>
              <label htmlFor="buscar" className="sr">Buscar documentos</label>
              <input id="buscar" type="search" placeholder="Buscar por nombre, categoría o período"
                value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
            </div>
            <div className="fila" role="group" aria-label="Filtrar por categoría">
              {categorias.map((c) => (
                <button key={c} className={categoria === c ? 'btn btn-chico' : 'btn btn-sec btn-chico'}
                  aria-pressed={categoria === c} onClick={() => setCategoria(c)}>{c}</button>
              ))}
            </div>
          </div>

          <div className="tarjeta" style={{ padding: '8px 16px' }}>
            <div className="tabla-wrap">
              <table>
                <thead><tr><th>Documento</th><th>Categoría</th><th>Período</th><th><span className="sr">Acción</span></th></tr></thead>
                <tbody>
                  {cargando && <tr><td colSpan={4} className="mu">Cargando documentos…</td></tr>}
                  {!cargando && docs.length === 0 && (
                    <tr><td colSpan={4} className="mu">Aún no hay documentos disponibles. Cuando la oficina los suba, aparecerán aquí.</td></tr>
                  )}
                  {!cargando && docs.length > 0 && visibles.length === 0 && (
                    <tr><td colSpan={4} className="mu">Ningún documento coincide con tu búsqueda.</td></tr>
                  )}
                  {visibles.map((d) => (
                    <tr key={d.id}>
                      <td>{d.title}</td>
                      <td className="mu">{d.category}</td>
                      <td className="mu">{d.period_label ?? '—'}</td>
                      <td>
                        <button className="btn btn-chico" disabled={!activo || ocupado === d.id} onClick={() => descargar(d.id)}>
                          {ocupado === d.id ? 'Preparando…' : 'Descargar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <aside className="tarjeta">
          <h3>Descargas recientes</h3>
          {historial.length === 0 && <p className="mu" style={{ marginTop: 8 }}>Todavía no has descargado documentos.</p>}
          {historial.map((h) => (
            <p className="mu" key={h.id} style={{ marginTop: 12 }}>
              {h.documents?.title ?? 'Documento eliminado'}<br />{fecha(h.downloaded_at)}
            </p>
          ))}
        </aside>
      </div>
    </>
  )
}
