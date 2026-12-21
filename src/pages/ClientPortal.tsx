import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Logo from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import StatusChip from '../components/StatusChip'
import Pie from '../components/Pie'
import { useAuth } from '../lib/auth'
import { mensajeDeFuncion, supabase } from '../lib/supabase'
import { CONFIG, waLink } from '../config'
import ClientData from './client/ClientData'
import ClientResources from './client/ClientResources'

type Documento = { id: string; title: string; category: string; period_label: string | null; created_at: string }
type Descarga = { id: string; downloaded_at: string; documents: { title: string } | null }
type PestanaCliente = 'documentos' | 'datos' | 'recursos'

const fecha = (iso: string) => new Date(iso).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })
const fechaCorta = (iso: string) => new Date(iso).toLocaleDateString('es-VE', { dateStyle: 'medium' })

export default function ClientPortal() {
  const { perfil, session, salir, recargarPerfil } = useAuth()
  const [pestana, setPestana] = useState<PestanaCliente>('documentos')
  const [docs, setDocs] = useState<Documento[]>([])
  const [historial, setHistorial] = useState<Descarga[]>([])
  const [cargando, setCargando] = useState(true)
  const [mensaje, setMensaje] = useState('')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [categoria, setCategoria] = useState('Todas')
  const [acepto, setAcepto] = useState(false)

  const activo = perfil?.status === 'active'
  const cfg = CONFIG as { pedirAceptacionPrivacidad?: boolean; moduloDatos?: boolean; moduloRecursos?: boolean }
  const mostrarDatos = Boolean(cfg.moduloDatos)
  const mostrarRecursos = Boolean(cfg.moduloRecursos)

  const cargar = useCallback(async () => {
    if (!session?.user?.id) {
      setCargando(false)
      return
    }
    const [d, h] = await Promise.all([
      supabase.from('documents').select('id,title,category,period_label,created_at').order('created_at', { ascending: false }),
      supabase.from('download_logs').select('id,downloaded_at,documents(title)')
        .eq('client_id', session.user.id).order('downloaded_at', { ascending: false }).limit(5),
    ])
    setDocs((d.data as Documento[]) ?? [])
    setHistorial((h.data as unknown as Descarga[]) ?? [])
    setCargando(false)
  }, [session])

  useEffect(() => { cargar() }, [cargar])

  useEffect(() => {
    if (pestana === 'datos' && !mostrarDatos) setPestana('documentos')
    if (pestana === 'recursos' && !mostrarRecursos) setPestana('documentos')
  }, [pestana, mostrarDatos, mostrarRecursos])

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

    const signedUrl = data?.url ?? data?.signed_url ?? data?.signedUrl
    if (error || !signedUrl) {
      return setMensaje(await mensajeDeFuncion(error, 'No se pudo descargar. Intenta de nuevo.'))
    }

    window.location.assign(signedUrl)
    setTimeout(cargar, 1500)
  }

  const aceptarPrivacidad = async () => {
    await supabase.rpc('accept_privacy')
    await recargarPerfil()
  }

  if (!perfil) return null
  const contacto = waLink(`Hola, soy ${perfil.company_name ?? 'cliente'}. Quisiera regularizar mi cuenta.`)

  if (cfg.pedirAceptacionPrivacidad && !perfil.privacy_accepted_at) {
    return (
      <>
        <header className="contenedor barra"><Logo /><button className="btn btn-sec" onClick={salir}>Salir</button></header>
        <main className="contenedor">
          <div className="tarjeta formulario">
            <h1 style={{ fontSize: '2.2rem' }}>Antes de continuar</h1>
            <p className="mu" style={{ margin: '12px 0' }}>
              Lee nuestro <Link to="/privacidad" target="_blank">aviso de privacidad</Link> para saber cómo cuidamos tu información.
            </p>
            <label style={{ display: 'flex', gap: 10, alignItems: 'center', margin: '16px 0' }}>
              <input type="checkbox" style={{ width: 22, minHeight: 22 }} checked={acepto} onChange={(e) => setAcepto(e.target.checked)} />
              He leído el aviso de privacidad
            </label>
            <button className="btn" disabled={!acepto} onClick={aceptarPrivacidad}>Continuar</button>
          </div>
        </main>
      </>
    )
  }

  return (
    <>
      <header className="contenedor barra">
        <Logo />
        <div className="acciones">
          <span className="mu">{perfil.company_name}</span>
          <StatusChip status={perfil.status} />
          <ThemeToggle />
          <button className="btn btn-sec" onClick={salir}>Salir</button>
        </div>
      </header>

      <main className="contenedor" style={{ paddingBottom: 48 }}>
        {!activo && (
          <section className="tarjeta aviso" role="alert">
            <div>
              <h2 style={{ fontSize: '1.9rem' }}>
                {perfil.status === 'suspended' ? 'Cuenta suspendida' : 'Aviso de pago pendiente'}
              </h2>
              <p className="mu" style={{ marginTop: 4 }}>
                Para descargar tus documentos, comunícate con la administración y regulariza tu cuenta.
              </p>
            </div>
            <a className="btn" href={contacto} target="_blank" rel="noreferrer">Contactar por WhatsApp</a>
          </section>
        )}

        <nav className="fila" aria-label="Secciones del portal" style={{ margin: '24px 0 8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={pestana === 'documentos' ? 'btn' : 'btn btn-sec'}
            aria-pressed={pestana === 'documentos'}
            onClick={() => setPestana('documentos')}
          >
            Mis documentos
          </button>
          {mostrarDatos && (
            <button
              type="button"
              className={pestana === 'datos' ? 'btn' : 'btn btn-sec'}
              aria-pressed={pestana === 'datos'}
              onClick={() => setPestana('datos')}
            >
              Formularios / Datos
            </button>
          )}
          {mostrarRecursos && (
            <button
              type="button"
              className={pestana === 'recursos' ? 'btn' : 'btn btn-sec'}
              aria-pressed={pestana === 'recursos'}
              onClick={() => setPestana('recursos')}
            >
              Recursos
            </button>
          )}
        </nav>

        {pestana === 'documentos' && (
          <>
            <h1 style={{ fontSize: '2.8rem', margin: '20px 0 16px' }}>Mis documentos</h1>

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
        )}

        {pestana === 'datos' && mostrarDatos && <ClientData />}
        {pestana === 'recursos' && mostrarRecursos && <ClientResources perfil={perfil} />}
      </main>
      <Pie />
    </>
  )
}
