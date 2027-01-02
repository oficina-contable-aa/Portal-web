import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import Logo from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import StatusChip from '../components/StatusChip'
import Pie from '../components/Pie'
import { useAuth } from '../lib/auth'
import { mensajeDeFuncion, supabase } from '../lib/supabase'
import { CONFIG, waLink } from '../config'
import ClientResources from './client/ClientResources'

type Documento = { id: string; title: string; category: string; period_label: string | null; created_at: string }
type Descarga = { id: string; downloaded_at: string; documents: { title: string } | null }
type CargaCliente = {
  id: string
  title: string
  file_name: string
  category: string
  period_label: string | null
  created_at: string
}
type PestanaCliente = 'documentos' | 'subir' | 'cartelera'

const MAX_ARCHIVOS_LOTE = 10
const CATEGORIAS_SUBIDA = ['Soportes', 'Retenciones', 'Contabilidad', 'SENIAT', 'Otros'] as const

const fecha = (iso: string) => new Date(iso).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })
const fechaCorta = (iso: string) => new Date(iso).toLocaleDateString('es-VE', { dateStyle: 'medium' })

export default function ClientPortal() {
  const { perfil, session, salir, recargarPerfil } = useAuth()
  const [pestana, setPestana] = useState<PestanaCliente>('documentos')
  const [docs, setDocs] = useState<Documento[]>([])
  const [historial, setHistorial] = useState<Descarga[]>([])
  const [cargasRecientes, setCargasRecientes] = useState<CargaCliente[]>([])
  const [totalDescargas, setTotalDescargas] = useState(0)
  const [totalCargas, setTotalCargas] = useState(0)
  const [cargando, setCargando] = useState(true)
  const [mensaje, setMensaje] = useState('')
  const [avisoSubida, setAvisoSubida] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [categoria, setCategoria] = useState('Todas')
  const [acepto, setAcepto] = useState(false)

  // Estado del formulario de subida múltiple del cliente hacia la oficina
  const [archivos, setArchivos] = useState<File[]>([])
  const [tituloSubida, setTituloSubida] = useState('')
  const [categoriaSubida, setCategoriaSubida] = useState<string>('Soportes')
  const [periodoSubida, setPeriodoSubida] = useState('')
  const [notaSubida, setNotaSubida] = useState('')

  const activo = perfil?.status === 'active' && !perfil?.archived
  const cfg = CONFIG as { pedirAceptacionPrivacidad?: boolean; moduloRecursos?: boolean; maxMB?: number }
  const mostrarCartelera = cfg.moduloRecursos !== false
  const maxMB = cfg.maxMB ?? 15

  const cargar = useCallback(async () => {
    const userId = session?.user?.id
    if (!userId) {
      setCargando(false)
      return
    }
    const [d, h, c, countDesc, countCarg] = await Promise.all([
      supabase.from('documents').select('id,title,category,period_label,created_at').order('created_at', { ascending: false }),
      supabase
        .from('download_logs')
        .select('id,downloaded_at,documents(title)')
        .eq('client_id', userId)
        .order('downloaded_at', { ascending: false })
        .limit(5),
      supabase
        .from('client_uploads')
        .select('id,title,file_name,category,period_label,created_at')
        .eq('client_id', userId)
        .order('created_at', { ascending: false })
        .limit(5),
      supabase.from('download_logs').select('id', { count: 'exact', head: true }).eq('client_id', userId),
      supabase.from('client_uploads').select('id', { count: 'exact', head: true }).eq('client_id', userId),
    ])
    setDocs((d.data as Documento[]) ?? [])
    setHistorial((h.data as unknown as Descarga[]) ?? [])
    setCargasRecientes((c.data as CargaCliente[]) ?? [])
    setTotalDescargas(countDesc.count ?? 0)
    setTotalCargas(countCarg.count ?? 0)
    setCargando(false)
  }, [session?.user?.id])

  useEffect(() => {
    void cargar()
  }, [cargar])

  useEffect(() => {
    if (pestana === 'cartelera' && !mostrarCartelera) setPestana('documentos')
  }, [pestana, mostrarCartelera])

  const categorias = useMemo(() => ['Todas', ...Array.from(new Set(docs.map((d) => d.category)))], [docs])
  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return docs.filter(
      (d) =>
        (categoria === 'Todas' || d.category === categoria) &&
        (!q || `${d.title} ${d.category} ${d.period_label ?? ''}`.toLowerCase().includes(q)),
    )
  }, [docs, busqueda, categoria])

  const primerDocumentoFecha = useMemo(() => {
    if (docs.length === 0) return null
    const minTs = Math.min(...docs.map((d) => new Date(d.created_at).getTime()))
    return new Date(minTs).toISOString()
  }, [docs])

  const primerCargaFecha = useMemo(() => {
    if (cargasRecientes.length === 0) return null
    const minTs = Math.min(...cargasRecientes.map((c) => new Date(c.created_at).getTime()))
    return new Date(minTs).toISOString()
  }, [cargasRecientes])

  const ultimaActualizacionFecha = docs[0]?.created_at ?? null
  const ultimaCargaFecha = cargasRecientes[0]?.created_at ?? null

  const descargar = async (id: string) => {
    setMensaje('')
    setOcupado(id)
    const { data, error } = await supabase.functions.invoke('download-document', { body: { documentId: id } })
    setOcupado(null)

    const signedUrl = data?.url ?? data?.signed_url ?? data?.signedUrl
    if (error || !signedUrl) {
      return setMensaje(await mensajeDeFuncion(error, 'No se pudo descargar. Intenta de nuevo.'))
    }

    window.location.assign(signedUrl)
    window.setTimeout(() => {
      void cargar()
    }, 1500)
  }

  const subirArchivosAOficina = async (e: FormEvent) => {
    e.preventDefault()
    setAvisoSubida(null)

    if (!activo || !session?.user?.id || !perfil) {
      return setAvisoSubida({ tipo: 'error', texto: 'Tu cuenta no está habilitada para subir archivos.' })
    }
    if (archivos.length === 0) {
      return setAvisoSubida({ tipo: 'error', texto: 'Selecciona al menos un archivo antes de enviar.' })
    }
    if (archivos.length > MAX_ARCHIVOS_LOTE) {
      return setAvisoSubida({ tipo: 'error', texto: `Puedes enviar hasta ${MAX_ARCHIVOS_LOTE} archivos por lote.` })
    }

    const limiteBytes = maxMB * 1024 * 1024
    const excedidos = archivos.filter((f) => f.size > limiteBytes)
    if (excedidos.length > 0) {
      return setAvisoSubida({
        tipo: 'error',
        texto: `Estos archivos superan ${maxMB} MB: ${excedidos.map((f) => f.name).join(', ')}.`,
      })
    }

    setSubiendo(true)

    const categoriaFinal = categoriaSubida.trim() || 'Soportes'
    const periodoFinal = periodoSubida.trim() || null
    const notaFinal = notaSubida.trim() || null
    const baseTitulo = tituloSubida.trim()

    const filasParaInsertar: Array<{
      client_id: string
      title: string
      category: string
      period_label: string | null
      notes: string | null
      file_name: string
      file_path: string
    }> = []

    const rutasSubidas: string[] = []

    for (let i = 0; i < archivos.length; i++) {
      const file = archivos[i]
      const limpio = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const storagePath = `${session.user.id}/${Date.now()}-${i}-${limpio}`
      const title = baseTitulo
        ? (archivos.length > 1 ? `${baseTitulo} (${i + 1})` : baseTitulo)
        : file.name

      const { error: uploadError } = await supabase.storage
        .from('client-uploads')
        .upload(storagePath, file, { upsert: false })

      if (uploadError) {
        if (rutasSubidas.length > 0) {
          await supabase.storage.from('client-uploads').remove(rutasSubidas)
        }
        setSubiendo(false)
        return setAvisoSubida({
          tipo: 'error',
          texto: `Falló al subir "${file.name}": ${uploadError.message}`,
        })
      }

      rutasSubidas.push(storagePath)
      filasParaInsertar.push({
        client_id: session.user.id,
        title,
        category: categoriaFinal,
        period_label: periodoFinal,
        notes: notaFinal,
        file_name: file.name,
        file_path: storagePath,
      })
    }

    const { data: registros, error: insertError } = await supabase
      .from('client_uploads')
      .insert(filasParaInsertar)
      .select('id,title,file_name,category,period_label')

    if (insertError) {
      await supabase.storage.from('client-uploads').remove(rutasSubidas)
      setSubiendo(false)
      return setAvisoSubida({
        tipo: 'error',
        texto: `Archivos revertidos porque falló el registro en base de datos: ${insertError.message}`,
      })
    }

    const { error: mailError } = await supabase.functions.invoke('notify-office-upload', {
      body: {
        clientId: session.user.id,
        companyName: perfil.company_name,
        rif: perfil.rif,
        category: categoriaFinal,
        periodLabel: periodoFinal,
        notes: notaFinal,
        files: (registros ?? filasParaInsertar).map((r) => ({
          uploadId: 'id' in r ? r.id : null,
          title: r.title,
          fileName: r.file_name,
          category: r.category,
          periodLabel: r.period_label,
        })),
      },
    })

    setSubiendo(false)
    setArchivos([])
    setTituloSubida('')
    setPeriodoSubida('')
    setNotaSubida('')
    await cargar()

    if (mailError) {
      return setAvisoSubida({
        tipo: 'exito',
        texto: `${filasParaInsertar.length} archivo(s) guardado(s), pero falló el envío del correo resumen a la oficina.`,
      })
    }

    setAvisoSubida({
      tipo: 'exito',
      texto: `${filasParaInsertar.length} archivo(s) enviado(s). Se envió un solo correo de notificación a la oficina.`,
    })
  }

  const aceptarPrivacidad = async () => {
    await supabase.rpc('accept_privacy')
    await recargarPerfil()
  }

  if (!perfil) return null
  const contacto = waLink(`Hola, soy ${perfil.company_name ?? 'cliente'}. Quisiera regularizar mi cuenta.`)

  if (cfg.pedirAceptacionPrivacidad && !perfil.privacy_accepted_at) {
    return (
      <div className="portal-page">
        <div className="barra-wrap">
          <header className="contenedor barra">
            <Logo />
            <button className="btn btn-sec" onClick={salir}>Salir</button>
          </header>
        </div>
        <main className="contenedor">
          <div className="tarjeta formulario">
            <h1 style={{ fontSize: '2.2rem' }}>Antes de continuar</h1>
            <p className="mu" style={{ margin: '12px 0' }}>
              Lee nuestro <Link to="/privacidad" target="_blank">aviso de privacidad</Link> para saber cómo cuidamos tu información.
            </p>
            <label style={{ display: 'flex', gap: 10, alignItems: 'center', margin: '16px 0' }}>
              <input
                type="checkbox"
                style={{ width: 22, minHeight: 22 }}
                checked={acepto}
                onChange={(e) => setAcepto(e.target.checked)}
              />
              He leído el aviso de privacidad
            </label>
            <button className="btn" disabled={!acepto} onClick={aceptarPrivacidad}>Continuar</button>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="portal-page">
      <div className="barra-wrap">
        <header className="contenedor barra">
          <Logo />
          <div className="acciones">
            <span className="mu">{perfil.company_name}</span>
            <StatusChip status={perfil.status} />
            <ThemeToggle />
            <button className="btn btn-sec" onClick={salir}>Salir</button>
          </div>
        </header>
      </div>

      <div className="portal-shell">
        <aside className="portal-sidebar" aria-label="Secciones del portal">
          <button
            type="button"
            className={pestana === 'documentos' ? 'portal-nav-item is-active' : 'portal-nav-item'}
            aria-current={pestana === 'documentos' ? 'page' : undefined}
            onClick={() => setPestana('documentos')}
          >
            Descargar archivos
          </button>
          <button
            type="button"
            className={pestana === 'subir' ? 'portal-nav-item is-active' : 'portal-nav-item'}
            aria-current={pestana === 'subir' ? 'page' : undefined}
            onClick={() => setPestana('subir')}
          >
            Cargar archivos
          </button>
          {mostrarCartelera && (
            <button
              type="button"
              className={pestana === 'cartelera' ? 'portal-nav-item is-active' : 'portal-nav-item'}
              aria-current={pestana === 'cartelera' ? 'page' : undefined}
              onClick={() => setPestana('cartelera')}
            >
              Cartelera informativa
            </button>
          )}
        </aside>

        <main className="portal-main">
          {!activo && (
            <section className="tarjeta aviso" role="alert" style={{ marginTop: 0, marginBottom: 16 }}>
              <div>
                <h2 style={{ fontSize: '1.7rem' }}>
                  {perfil.status === 'suspended' ? 'Cuenta suspendida' : 'Aviso de pago pendiente'}
                </h2>
                <p className="mu" style={{ marginTop: 4 }}>
                  Para subir o descargar tus documentos, comunícate con la administración y regulariza tu cuenta.
                </p>
              </div>
              <a className="btn" href={contacto} target="_blank" rel="noreferrer">Contactar por WhatsApp</a>
            </section>
          )}

          {pestana === 'documentos' && (
            <>
              <h1 style={{ fontSize: '2.5rem', marginBottom: 12 }}>Mis documentos</h1>

              <div className="resumen">
                <div className="tarjeta">
                  <span className="mu">Documentos disponibles</span>
                  <strong>{cargando ? '…' : docs.length}</strong>
                  <small className="mu">
                    {primerDocumentoFecha ? `Desde el ${fechaCorta(primerDocumentoFecha)}` : 'Sin documentos iniciales'}
                  </small>
                </div>
                <div className="tarjeta">
                  <span className="mu">Última actualización</span>
                  <strong>{ultimaActualizacionFecha ? fechaCorta(ultimaActualizacionFecha) : '—'}</strong>
                  <small className="mu">Descargas acumuladas: {cargando ? '…' : totalDescargas}</small>
                </div>
                <div className="tarjeta">
                  <span className="mu">Estado de tu cuenta</span>
                  <div style={{ margin: '4px 0' }}><StatusChip status={perfil.status} /></div>
                  <small className="mu">Cargas acumuladas: {cargando ? '…' : totalCargas}</small>
                </div>
              </div>

              {mensaje && <p className="error" role="alert">{mensaje}</p>}

              <div className="portal-grid">
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'grid', gap: 10, marginBottom: 12 }}>
                    <label htmlFor="buscar" className="sr">Buscar documentos</label>
                    <input
                      id="buscar"
                      type="search"
                      placeholder="Buscar por nombre, categoría o período"
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                    />
                    <div className="fila" role="group" aria-label="Filtrar por categoría">
                      {categorias.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={categoria === c ? 'btn btn-chico' : 'btn btn-sec btn-chico'}
                          aria-pressed={categoria === c}
                          onClick={() => setCategoria(c)}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="tarjeta tarjeta-accion" style={{ padding: '8px 16px' }}>
                    <div className="tabla-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Documento</th>
                            <th>Categoría</th>
                            <th>Período</th>
                            <th><span className="sr">Acción</span></th>
                          </tr>
                        </thead>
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
                              <td style={{ overflowWrap: 'anywhere' }}>{d.title}</td>
                              <td className="mu">{d.category}</td>
                              <td className="mu">{d.period_label ?? '—'}</td>
                              <td>
                                <button
                                  type="button"
                                  className="btn btn-chico"
                                  disabled={!activo || ocupado === d.id}
                                  onClick={() => void descargar(d.id)}
                                >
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

                <aside className="tarjeta tarjeta-accion" style={{ minWidth: 0 }}>
                  <h3>Descargas recientes</h3>
                  {historial.length === 0 && <p className="mu" style={{ marginTop: 8 }}>Todavía no has descargado documentos.</p>}
                  {historial.map((h) => (
                    <p className="mu" key={h.id} style={{ marginTop: 12, overflowWrap: 'anywhere' }}>
                      {h.documents?.title ?? 'Documento eliminado'}<br />{fecha(h.downloaded_at)}
                    </p>
                  ))}
                </aside>
              </div>
            </>
          )}

          {pestana === 'subir' && (
            <>
              <h1 style={{ fontSize: '2.5rem', marginBottom: 12 }}>Enviar archivos a la oficina</h1>

              <div className="resumen">
                <div className="tarjeta">
                  <span className="mu">Cargas acumuladas</span>
                  <strong>{cargando ? '…' : totalCargas}</strong>
                  <small className="mu">
                    {primerCargaFecha ? `Desde el ${fechaCorta(primerCargaFecha)}` : 'Sin envíos iniciales'}
                  </small>
                </div>
                <div className="tarjeta">
                  <span className="mu">Última actualización</span>
                  <strong>{ultimaCargaFecha ? fechaCorta(ultimaCargaFecha) : '—'}</strong>
                  <small className="mu">Último envío registrado</small>
                </div>
                <div className="tarjeta">
                  <span className="mu">Límite de envío</span>
                  <strong>{maxMB} MB</strong>
                  <small className="mu">Hasta {MAX_ARCHIVOS_LOTE} archivos por lote</small>
                </div>
              </div>

              <div className="portal-grid">
                <section className="tarjeta tarjeta-accion" style={{ minWidth: 0 }}>
                  <h3>Nuevo envío por lote</h3>
                  <p className="mu" style={{ marginTop: 4 }}>
                    Sube soportes o recaudos (máx. {maxMB} MB por archivo, hasta {MAX_ARCHIVOS_LOTE} por envío). Al enviar, se notificará por correo a la administración.
                  </p>
                  {avisoSubida && (
                    <p className={avisoSubida.tipo === 'error' ? 'error' : 'exito'} role="status" style={{ marginTop: 10 }}>
                      {avisoSubida.texto}
                    </p>
                  )}
                  <form onSubmit={(e) => void subirArchivosAOficina(e)} style={{ marginTop: 14, display: 'grid', gap: 12 }}>
                    <input
                      type="file"
                      multiple
                      disabled={!activo || subiendo}
                      onChange={(e) => setArchivos(Array.from(e.target.files ?? []))}
                    />
                    {archivos.length > 0 && (
                      <p className="mu" style={{ margin: 0, overflowWrap: 'anywhere' }}>
                        Seleccionados ({archivos.length}): {archivos.map((f) => f.name).join(', ')}
                      </p>
                    )}
                    <div className="grid2">
                      <input
                        type="text"
                        placeholder="Título o referencia del lote (opcional)"
                        value={tituloSubida}
                        disabled={!activo || subiendo}
                        onChange={(e) => setTituloSubida(e.target.value)}
                      />
                      <select
                        aria-label="Categoría"
                        value={categoriaSubida}
                        disabled={!activo || subiendo}
                        onChange={(e) => setCategoriaSubida(e.target.value)}
                      >
                        {CATEGORIAS_SUBIDA.map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="Período (ej. Dic 2026)"
                        value={periodoSubida}
                        disabled={!activo || subiendo}
                        onChange={(e) => setPeriodoSubida(e.target.value)}
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="Nota breve para la oficina (opcional)"
                      value={notaSubida}
                      disabled={!activo || subiendo}
                      onChange={(e) => setNotaSubida(e.target.value)}
                    />
                    <div>
                      <button className="btn" type="submit" disabled={!activo || subiendo || archivos.length === 0}>
                        {subiendo ? 'Subiendo lote y notificando…' : `Enviar ${archivos.length > 1 ? `(${archivos.length}) ` : ''}a la oficina`}
                      </button>
                    </div>
                  </form>
                </section>

                <aside className="tarjeta" style={{ minWidth: 0 }}>
                  <h3>Cargas recientes</h3>
                  {cargasRecientes.length === 0 && <p className="mu" style={{ marginTop: 8 }}>Todavía no has enviado archivos.</p>}
                  {cargasRecientes.map((c) => (
                    <p className="mu" key={c.id} style={{ marginTop: 12, overflowWrap: 'anywhere' }}>
                      {c.title || c.file_name} · <span className="mu">{c.category}</span><br />{fecha(c.created_at)}
                    </p>
                  ))}
                </aside>
              </div>
            </>
          )}

          {pestana === 'cartelera' && mostrarCartelera && <ClientResources perfil={perfil} />}
        </main>
      </div>
      <Pie />
    </div>
  )
}
