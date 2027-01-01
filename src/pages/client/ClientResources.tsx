import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CONFIG, TIPOS_RECURSO, type TipoRecurso } from '../../config'
import type { Perfil } from '../../lib/auth'
import { mensajeDeFuncion, supabase } from '../../lib/supabase'

// ---------------------------------------------------------------------------
// Cartelera informativa del cliente, con miniaturas reales de imágenes y de PDF.
//
// - Imágenes: se muestran con la URL firmada que entrega la función "download-resource".
// - PDF: se dibuja la primera página en un <canvas> con PDF.js. La librería se carga solo
//   cuando hace falta y desde un CDN con versión fija (NO se instala nada con npm).
//   Para apagar esta función, pon VISTA_PREVIA_PDF = false: los PDF mostrarán la tarjeta limpia.
//   (El enlace firmado fuerza "descarga", por eso no se puede usar <iframe> ni <object>.)
// - Word, Excel y otros formatos: tarjeta con ícono, extensión y nombre.
// ---------------------------------------------------------------------------

type Recurso = {
  id: string
  kind: TipoRecurso
  title: string
  summary: string | null
  body: string | null
  file_name: string | null
  file_path: string | null
  published_at: string | null
}

type ClaseArchivo = 'imagen' | 'pdf' | 'otro'
type EstadoMiniatura = { estado: 'cargando' | 'listo' | 'error'; src?: string; error?: string }
type ResultadoUrl = { url?: string; error?: string; sesion?: boolean }
type ModuloPdfJs = {
  GlobalWorkerOptions: { workerSrc: string }
  getDocument: (src: { data: Uint8Array }) => {
    promise: Promise<{
      getPage: (n: number) => Promise<{
        getViewport: (opts: { scale: number }) => { width: number; height: number }
        render: (opts: {
          canvasContext: CanvasRenderingContext2D
          viewport: { width: number; height: number }
        }) => { promise: Promise<void> }
      }>
      destroy: () => void
    }>
  }
}

const MAX_MINIATURAS_AUTO = 6
const IMAGEN_EXT = /\.(png|jpe?g|webp|gif|avif)$/i
const PDF_EXT = /\.pdf$/i

const VISTA_PREVIA_PDF = true
const PDFJS_VERSION = '4.10.38' // versión fija: si la cambias, pruébala antes de publicar
const PDFJS_URL = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.min.mjs`
const PDFJS_WORKER_URL = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.mjs`
const PDF_MAX_MB = 15 // no se dibuja la miniatura de PDF más pesados (solo se ofrece descargar)
const ANCHO_MINIATURA_PDF = 640 // píxeles

const VIGENCIA_URL_MS = 40_000 // el enlace firmado dura 60 s: se reutiliza máximo 40 s
const MSG_SESION = 'Tu sesión venció. Inicia sesión de nuevo para ver los archivos.'

const fechaCorta = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-VE', { dateStyle: 'medium' }) : null

const extensionArchivo = (nombre: string | null) => {
  if (!nombre) return 'ARCHIVO'
  const partes = nombre.split('.')
  return partes.length > 1 ? partes[partes.length - 1].toUpperCase() : 'ARCHIVO'
}

const claseDeArchivo = (nombre: string | null): ClaseArchivo => {
  if (!nombre) return 'otro'
  if (IMAGEN_EXT.test(nombre)) return 'imagen'
  if (PDF_EXT.test(nombre)) return 'pdf'
  return 'otro'
}

// Familia legible para el fallback (Word, Excel, etc.)
const familiaArchivo = (nombre: string | null) => {
  const ext = extensionArchivo(nombre).toLowerCase()
  if (['doc', 'docx', 'odt', 'rtf'].includes(ext)) return 'Documento de Word'
  if (['xls', 'xlsx', 'csv', 'ods'].includes(ext)) return 'Hoja de cálculo'
  if (['ppt', 'pptx', 'odp'].includes(ext)) return 'Presentación'
  if (['zip', 'rar', '7z'].includes(ext)) return 'Archivo comprimido'
  if (ext === 'txt') return 'Texto'
  if (ext === 'pdf') return 'Documento PDF'
  return 'Archivo adjunto'
}

// Compatible con TIPOS_RECURSO como texto ("Artículo") o como objeto ({ label, clase })
const datosTipo = (kind: string): { label: string; clase: string } => {
  const m = (TIPOS_RECURSO as Record<string, unknown>)[kind]
  if (typeof m === 'string') return { label: m, clase: 'in' }
  if (m && typeof m === 'object') {
    const o = m as { label?: string; clase?: string }
    return { label: o.label ?? kind, clase: o.clase ?? 'in' }
  }
  return { label: kind, clase: 'in' }
}

// Lee la URL firmada sin suponer el nombre exacto del campo
const extraerUrl = (data: unknown): string | null => {
  const raw = data as Record<string, unknown> | null
  if (!raw || typeof raw !== 'object') return null
  for (const k of ['url', 'signed_url', 'signedUrl', 'signedURL', 'downloadUrl']) {
    const v = raw[k]
    if (typeof v === 'string' && v) return v
  }
  return null
}

const estadoHttp = (error: unknown): number | null => {
  if (!error || typeof error !== 'object') return null
  const errObj = error as { status?: unknown; context?: { status?: unknown } }
  if (typeof errObj.context?.status === 'number') return errObj.context.status
  if (typeof errObj.status === 'number') return errObj.status
  return null
}

let moduloPdfPromesa: Promise<ModuloPdfJs> | null = null

function cargarPdfJs(): Promise<ModuloPdfJs> {
  if (!moduloPdfPromesa) {
    const especificador: string = PDFJS_URL
    moduloPdfPromesa = import(/* @vite-ignore */ especificador).then((mod) => {
      const pdfjs = mod as unknown as ModuloPdfJs
      pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL
      return pdfjs
    })
  }
  return moduloPdfPromesa
}

// Dibuja la primera página de un PDF y devuelve una imagen (data URL)
async function miniaturaDePdf(url: string): Promise<string> {
  const res = await fetch(url)
  if (!res.ok) throw new Error('No se pudo leer el PDF.')
  const largo = Number(res.headers.get('content-length') ?? 0)
  if (largo > PDF_MAX_MB * 1024 * 1024) throw new Error('PDF muy pesado para mostrar una vista previa.')
  const bytes = new Uint8Array(await res.arrayBuffer())
  if (bytes.length > PDF_MAX_MB * 1024 * 1024) throw new Error('PDF muy pesado para mostrar una vista previa.')

  const pdfjs = await cargarPdfJs()
  const doc = await pdfjs.getDocument({ data: bytes }).promise
  try {
    const pagina = await doc.getPage(1)
    const base = pagina.getViewport({ scale: 1 })
    const vista = pagina.getViewport({ scale: ANCHO_MINIATURA_PDF / base.width })
    const lienzo = document.createElement('canvas')
    lienzo.width = Math.floor(vista.width)
    lienzo.height = Math.floor(vista.height)
    const ctx = lienzo.getContext('2d')
    if (!ctx) throw new Error('No se pudo dibujar la vista previa.')
    await pagina.render({ canvasContext: ctx, viewport: vista }).promise
    return lienzo.toDataURL('image/jpeg', 0.82)
  } finally {
    void doc.destroy()
  }
}

function IconoArchivo() {
  return (
    <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <path d="M9 13h6M9 17h4" />
    </svg>
  )
}

export default function ClientResources({ perfil }: { perfil: Perfil }) {
  const [recursos, setRecursos] = useState<Recurso[]>([])
  const [cargando, setCargando] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [tipo, setTipo] = useState<'todos' | TipoRecurso>('todos')
  const [mensaje, setMensaje] = useState('')
  const [sesionVencida, setSesionVencida] = useState(false)
  const [ocupadoId, setOcupadoId] = useState<string | null>(null)
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({})
  const [miniaturas, setMiniaturas] = useState<Record<string, EstadoMiniatura>>({})
  const [visor, setVisor] = useState<{ titulo: string; src: string } | null>(null)

  const desmontadoRef = useRef(false)
  const generacionRef = useRef(0)
  const iniciadosRef = useRef<Set<string>>(new Set()) // miniaturas ya intentadas (evita repetir)
  const cacheUrlRef = useRef>(new Map())
  const enVueloRef = useRef>>(new Map())
  const colaPdfRef = useRef<Promise<void>>(Promise.resolve())
  const visorRef = useRef<HTMLDialogElement>(null)

  const activo = perfil?.status === 'active' && !perfil?.archived

  useEffect(() => {
    desmontadoRef.current = false
    return () => {
      desmontadoRef.current = true
    }
  }, [])

  // ---- Carga de recursos publicados ----
  useEffect(() => {
    let cancelado = false
    setCargando(true)
    setMensaje('')
    supabase
      .from('resources')
      .select('id,kind,title,summary,body,file_name,file_path,published_at')
      .eq('published', true)
      .order('published_at', { ascending: false })
      .then(({ data, error }) => {
        if (cancelado || desmontadoRef.current) return
        if (error) {
          setMensaje('No se pudo cargar la cartelera. Intenta de nuevo en un momento.')
          setRecursos([])
        } else {
          setRecursos((data as Recurso[]) ?? [])
        }
        setCargando(false)
      })
    return () => {
      cancelado = true
    }
  }, [])

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return recursos.filter(
      (r) =>
        (tipo === 'todos' || r.kind === tipo) &&
        (!q || `${r.title} ${r.summary ?? ''} ${r.body ?? ''} ${r.file_name ?? ''}`.toLowerCase().includes(q)),
    )
  }, [recursos, busqueda, tipo])

  const visiblesRef = useRef<Recurso[]>(visibles)
  visiblesRef.current = visibles

  // Invalida generación de precarga al cambiar filtro o búsqueda
  useEffect(() => {
    generacionRef.current += 1
  }, [busqueda, tipo])

  // ---- URL firmada (defensiva: reutiliza, evita duplicados, reintenta una vez si la sesión venció) ----
  const pedirUrl = useCallback((id: string, { fresca = false } = {}): Promise<ResultadoUrl> => {
    const guardada = cacheUrlRef.current.get(id)
    if (!fresca && guardada && Date.now() - guardada.ts < VIGENCIA_URL_MS) {
      return Promise.resolve({ url: guardada.url })
    }
    const previa = enVueloRef.current.get(id)
    if (previa) return previa

    const tarea = (async (): Promise<ResultadoUrl> => {
      for (let intento = 0; intento < 2; intento++) {
        const { data, error } = await supabase.functions.invoke('download-resource', { body: { resourceId: id } })
        const url = extraerUrl(data)
        if (!error && url) {
          cacheUrlRef.current.set(id, { url, ts: Date.now() })
          return { url }
        }
        const http = estadoHttp(error)
        if (http === 401) {
          if (intento === 0) {
            const { error: e2 } = await supabase.auth.refreshSession()
            if (!e2) continue // sesión renovada: se reintenta una vez
          }
          return { error: MSG_SESION, sesion: true }
        }
        const texto = error
          ? await mensajeDeFuncion(error, 'No se pudo obtener el archivo.')
          : 'El servidor no devolvió el archivo.'
        return { error: texto }
      }
      return { error: MSG_SESION, sesion: true }
    })().finally(() => {
      enVueloRef.current.delete(id)
    })

    enVueloRef.current.set(id, tarea)
    return tarea
  }, [])

  // ---- Miniaturas ----
  const ponerMiniatura = useCallback((id: string, m: EstadoMiniatura, gen?: number) => {
    if (desmontadoRef.current) return
    if (typeof gen === 'number' && gen !== generacionRef.current) return
    setMiniaturas((prev) => ({ ...prev, [id]: m }))
  }, [])

  const cargarMiniatura = useCallback(
    async (r: Recurso, opts: { fresca?: boolean; gen?: number } = {}) => {
      const clase = claseDeArchivo(r.file_name)
      if (!r.file_path || clase === 'otro') return
      if (clase === 'pdf' && !VISTA_PREVIA_PDF) return

      const gen = opts.gen ?? generacionRef.current
      iniciadosRef.current.add(r.id)
      ponerMiniatura(r.id, { estado: 'cargando' }, gen)

      const res = await pedirUrl(r.id, { fresca: opts.fresca })
      if (desmontadoRef.current) return

      if (!res.url) {
        if (res.sesion) setSesionVencida(true)
        ponerMiniatura(r.id, { estado: 'error', error: res.error ?? 'No se pudo cargar la vista previa.' }, gen)
        return
      }
      if (clase === 'imagen') {
        ponerMiniatura(r.id, { estado: 'listo', src: res.url }, gen)
        return
      }
      // PDF: se dibuja de a uno para no saturar el navegador
      const url = res.url
      colaPdfRef.current = colaPdfRef.current.then(async () => {
        if (desmontadoRef.current || gen !== generacionRef.current) return
        try {
          const src = await miniaturaDePdf(url)
          ponerMiniatura(r.id, { estado: 'listo', src }, gen)
        } catch (e) {
          ponerMiniatura(
            r.id,
            { estado: 'error', error: e instanceof Error ? e.message : 'No se pudo generar la vista previa.' },
            gen,
          )
        }
      })
    },
    [pedirUrl, ponerMiniatura],
  )

  // Precarga automática: solo los primeros 6 visibles que tengan imagen o PDF.
  const idsAuto = useMemo(() => {
    if (!activo || cargando || sesionVencida) return ''
    return visibles
      .slice(0, MAX_MINIATURAS_AUTO)
      .filter((r) => {
        const c = claseDeArchivo(r.file_name)
        return r.file_path && (c === 'imagen' || (c === 'pdf' && VISTA_PREVIA_PDF))
      })
      .map((r) => r.id)
      .join('|')
  }, [activo, cargando, sesionVencida, visibles])

  useEffect(() => {
    if (!idsAuto) return
    const gen = generacionRef.current
    for (const id of idsAuto.split('|')) {
      if (iniciadosRef.current.has(id)) continue
      const r = visiblesRef.current.find((x) => x.id === id)
      if (r) void cargarMiniatura(r, { gen })
    }
  }, [idsAuto, cargarMiniatura])

  const reintentar = (r: Recurso) => {
    cacheUrlRef.current.delete(r.id)
    void cargarMiniatura(r, { fresca: true, gen: generacionRef.current })
  }

  // ---- Acciones ----
  const descargar = async (id: string) => {
    setMensaje('')
    setOcupadoId(id)
    const res = await pedirUrl(id, { fresca: true }) // el enlace dura 60 s: siempre uno nuevo
    setOcupadoId(null)
    if (desmontadoRef.current) return
    if (!res.url) {
      if (res.sesion) setSesionVencida(true)
      setMensaje(res.error ?? 'No se pudo descargar el archivo.')
      return
    }
    const a = document.createElement('a')
    a.href = res.url
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    a.click()
  }

  const verImagen = async (r: Recurso) => {
    setMensaje('')
    setOcupadoId(r.id)
    const res = await pedirUrl(r.id, { fresca: true })
    setOcupadoId(null)
    if (desmontadoRef.current) return
    if (!res.url) {
      if (res.sesion) setSesionVencida(true)
      setMensaje(res.error ?? 'No se pudo abrir la imagen.')
      return
    }
    setVisor({ titulo: r.title, src: res.url })
  }

  useEffect(() => {
    const d = visorRef.current
    if (!d) return
    if (visor && !d.open) d.showModal()
    if (!visor && d.open) d.close()
  }, [visor])

  const avisoRecursos =
    (CONFIG as { avisoRecursos?: string }).avisoRecursos ??
    'Publicaciones informativas y plantillas de referencia de la oficina.'

  return (
    <>
      <h1 style={{ fontSize: '2.8rem', margin: '8px 0 8px' }}>Cartelera Informativa</h1>
      <p className="mu" style={{ marginBottom: 16 }}>
        Comunicados, normativas explicadas, plantillas e instructivos de la oficina.
      </p>
      <p className="tarjeta aviso-legal" role="note">{avisoRecursos}</p>
      {!activo && (
        <p className="error" role="alert">
          El centro de recursos está disponible para cuentas activas. Comunícate con la oficina.
        </p>
      )}
      {sesionVencida && (
        <div className="tarjeta" role="alert" style={{ marginBottom: 16 }}>
          <p className="error" style={{ margin: 0 }}>{MSG_SESION}</p>
          <button type="button" className="btn btn-chico" style={{ marginTop: 10 }} onClick={() => void supabase.auth.signOut()}>
            Iniciar sesión de nuevo
          </button>
        </div>
      )}
      {mensaje && !sesionVencida && <p className="error" role="alert">{mensaje}</p>}

      <div style={{ display: 'grid', gap: 10, marginBottom: 18 }}>
        <div>
          <label htmlFor="buscar-r" className="sr">Buscar recursos</label>
          <input
            id="buscar-r"
            type="search"
            placeholder="Buscar por título, contenido o archivo"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
        <div className="fila" role="group" aria-label="Filtrar por tipo">
          {(['todos', ...Object.keys(TIPOS_RECURSO)] as ('todos' | TipoRecurso)[]).map((t) => (
            <button
              key={t}
              type="button"
              className={tipo === t ? 'btn btn-chico' : 'btn btn-sec btn-chico'}
              aria-pressed={tipo === t}
              onClick={() => setTipo(t)}
            >
              {t === 'todos' ? 'Todos' : datosTipo(t).label}
            </button>
          ))}
        </div>
      </div>

      {cargando && <p className="mu">Cargando…</p>}
      {!cargando && visibles.length === 0 && (
        <div className="tarjeta"><p className="mu">No hay recursos para mostrar.</p></div>
      )}

      <div className="rejilla3">
        {visibles.map((r) => {
          const meta = datosTipo(r.kind)
          const clase = claseDeArchivo(r.file_name)
          const puedeMiniatura = !!r.file_path && (clase === 'imagen' || (clase === 'pdf' && VISTA_PREVIA_PDF))
          const mini = miniaturas[r.id]
          const expandido = !!abiertos[r.id]
          const f = fechaCorta(r.published_at)

          return (
            <article key={r.id} className="tarjeta" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
              {r.file_path && (
                <div
                  style={{
                    borderRadius: 8,
                    border: '1px solid var(--ln)',
                    background: 'var(--bg)',
                    overflow: 'hidden',
                    aspectRatio: '16 / 10',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {mini?.estado === 'listo' && mini.src ? (
                    clase === 'imagen' ? (
                      <button
                        type="button"
                        onClick={() => void verImagen(r)}
                        style={{ width: '100%', height: '100%', padding: 0, border: 0, background: 'transparent', cursor: 'zoom-in' }}
                        aria-label={`Ver ${r.title} en tamaño completo`}
                      >
                        <img
                          src={mini.src}
                          alt={r.title}
                          loading="lazy"
                          onError={() => ponerMiniatura(r.id, { estado: 'error', error: 'No se pudo mostrar la imagen.' })}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      </button>
                    ) : (
                      <img
                        src={mini.src}
                        alt={`Primera página de ${r.title}`}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top', display: 'block' }}
                      />
                    )
                  ) : mini?.estado === 'cargando' ? (
                    <p className="mu" role="status" style={{ margin: 0 }}>Cargando vista previa…</p>
                  ) : (
                    <div style={{ padding: 12, textAlign: 'center', display: 'grid', gap: 6, justifyItems: 'center' }}>
                      <span className="mu"><IconoArchivo /></span>
                      <span className="chip">{extensionArchivo(r.file_name)}</span>
                      <span style={{ fontSize: '.82rem' }}>{familiaArchivo(r.file_name)}</span>
                      <span className="mu" style={{ fontSize: '.8rem', overflowWrap: 'anywhere' }}>{r.file_name ?? 'Adjunto'}</span>
                      {mini?.estado === 'error' && (
                        <span className="mu" style={{ fontSize: '.78rem' }}>{mini.error}</span>
                      )}
                      {puedeMiniatura && activo && !sesionVencida && (
                        <button type="button" className="btn btn-sec btn-chico" onClick={() => reintentar(r)}>
                          {mini?.estado === 'error' ? 'Reintentar vista previa' : 'Ver vista previa'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="fila" style={{ justifyContent: 'space-between', gap: 8 }}>
                <span className={`chip ${meta.clase}`}>{meta.label}</span>
                {f && <span className="mu" style={{ fontSize: '.82rem' }}>{f}</span>}
              </div>

              <h2 style={{ fontSize: '1.45rem' }}>{r.title}</h2>
              {r.summary && <p className="mu" style={{ fontSize: '.92rem' }}>{r.summary}</p>}

              {r.body && (
                <>
                  <button
                    type="button"
                    className="btn btn-sec btn-chico"
                    aria-expanded={expandido}
                    onClick={() => setAbiertos((prev) => ({ ...prev, [r.id]: !prev[r.id] }))}
                  >
                    {expandido ? 'Ocultar contenido' : 'Leer contenido'}
                  </button>
                  {expandido && (
                    <p style={{ whiteSpace: 'pre-line', fontSize: '.92rem', overflowWrap: 'anywhere' }}>{r.body}</p>
                  )}
                </>
              )}

              {r.file_path && (
                <button
                  type="button"
                  className="btn btn-chico"
                  disabled={!activo || ocupadoId === r.id}
                  onClick={() => void descargar(r.id)}
                >
                  {ocupadoId === r.id ? 'Preparando…' : `Descargar ${r.file_name ?? 'archivo'}`}
                </button>
              )}
            </article>
          )
        })}
      </div>

      {/* Visor de imagen a tamaño completo */}
      <dialog
        ref={visorRef}
        onClose={() => setVisor(null)}
        onClick={(e) => { if (e.target === e.currentTarget) setVisor(null) }}
        aria-label={visor ? `Imagen: ${visor.titulo}` : 'Imagen'}
        style={{ maxWidth: 'min(94vw, 1100px)', padding: 12, border: '1px solid var(--ln)', borderRadius: 12, background: 'var(--bg)', color: 'inherit' }}
      >
        {visor && (
          <div style={{ display: 'grid', gap: 10 }}>
            <img src={visor.src} alt={visor.titulo} style={{ maxWidth: '100%', maxHeight: '80vh', objectFit: 'contain', display: 'block', margin: '0 auto' }} />
            <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mu" style={{ overflowWrap: 'anywhere' }}>{visor.titulo}</span>
              <button type="button" className="btn btn-chico" onClick={() => setVisor(null)}>Cerrar</button>
            </div>
          </div>
        )}
      </dialog>
    </>
  )
}
