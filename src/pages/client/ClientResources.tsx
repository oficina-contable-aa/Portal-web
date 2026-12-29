import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CONFIG, TIPOS_RECURSO, type TipoRecurso } from '../../config'
import type { Perfil } from '../../lib/auth'
import { mensajeDeFuncion, supabase } from '../../lib/supabase'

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

const MAX_MINIATURAS_AUTO = 6
const IMAGEN_EXT = /\.(png|jpe?g|webp|gif|avif)$/i

const fechaCorta = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-VE', { dateStyle: 'medium' }) : null

const extensionArchivo = (nombre: string | null) => {
  if (!nombre) return 'ARCHIVO'
  const partes = nombre.split('.')
  return partes.length > 1 ? partes[partes.length - 1].toUpperCase() : 'ARCHIVO'
}

// Pestaña "Recursos": artículos, normativas, plantillas y guías que publica la oficina.
export default function ClientResources({ perfil }: { perfil: Perfil }) {
  const [recursos, setRecursos] = useState<Recurso[]>([])
  const [cargando, setCargando] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [tipo, setTipo] = useState<'todos' | TipoRecurso>('todos')
  const [mensaje, setMensaje] = useState('')
  const [ocupadoId, setOcupadoId] = useState<string | null>(null)
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({})
  const [urlsFirmadas, setUrlsFirmadas] = useState<Record<string, string>>({})
  const [cargandoThumbId, setCargandoThumbId] = useState<string | null>(null)
  const intentadosAutoRef = useRef<Set<string>>(new Set())

  const activo = perfil?.status === 'active' && !perfil?.archived

  useEffect(() => {
    let cancelado = false
    supabase
      .from('resources')
      .select('id,kind,title,summary,body,file_name,file_path,published_at')
      .eq('published', true)
      .order('published_at', { ascending: false })
      .then(({ data }) => {
        if (cancelado) return
        setRecursos((data as Recurso[]) ?? [])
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

  const obtenerUrlFirmada = useCallback(async (id: string): Promise<string | null> => {
    if (urlsFirmadas[id]) return urlsFirmadas[id]
    const { data, error } = await supabase.functions.invoke('download-resource', { body: { resourceId: id } })
    const url = data?.url ?? data?.signed_url ?? data?.signedUrl ?? null
    if (error || !url) return null
    setUrlsFirmadas((prev) => ({ ...prev, [id]: url }))
    return url
  }, [urlsFirmadas])

  // Precarga automática solo para los primeros 6 elementos visibles con imagen
  useEffect(() => {
    if (!activo || cargando) return
    const candidatos = visibles
      .slice(0, MAX_MINIATURAS_AUTO)
      .filter(
        (r) =>
          r.file_path &&
          r.file_name &&
          IMAGEN_EXT.test(r.file_name) &&
          !urlsFirmadas[r.id] &&
          !intentadosAutoRef.current.has(r.id),
      )

    if (candidatos.length === 0) return

    let cancelado = false
    for (const r of candidatos) intentadosAutoRef.current.add(r.id)

    void Promise.all(
      candidatos.map(async (r) => {
        const url = await obtenerUrlFirmada(r.id)
        return url ? ([r.id, url] as const) : null
      }),
    ).then((resultados) => {
      if (cancelado) return
      const nuevas: Record<string, string> = {}
      for (const par of resultados) {
        if (par) nuevas[par[0]] = par[1]
      }
      if (Object.keys(nuevas).length > 0) {
        setUrlsFirmadas((prev) => ({ ...prev, ...nuevas }))
      }
    })

    return () => {
      cancelado = true
    }
  }, [activo, cargando, visibles, urlsFirmadas, obtenerUrlFirmada])

  const cargarMiniatura = useCallback(
    async (recurso: Recurso) => {
      if (!activo || !recurso.file_path || !recurso.file_name || !IMAGEN_EXT.test(recurso.file_name)) return
      if (urlsFirmadas[recurso.id] || cargandoThumbId === recurso.id) return
      setCargandoThumbId(recurso.id)
      await obtenerUrlFirmada(recurso.id)
      setCargandoThumbId(null)
    },
    [activo, urlsFirmadas, cargandoThumbId, obtenerUrlFirmada],
  )

  const descargar = async (id: string) => {
    setMensaje('')
    setOcupadoId(id)
    const url = await obtenerUrlFirmada(id)
    setOcupadoId(null)
    if (!url) {
      const { error } = await supabase.functions.invoke('download-resource', { body: { resourceId: id } })
      return setMensaje(await mensajeDeFuncion(error, 'No se pudo descargar el archivo.'))
    }
    window.open(url, '_blank', 'noopener,noreferrer')
  }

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
      {mensaje && <p className="error" role="alert">{mensaje}</p>}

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
              {t === 'todos' ? 'Todos' : (TIPOS_RECURSO[t]?.label ?? t)}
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
          const meta = TIPOS_RECURSO[r.kind]
          const esImagen = !!(r.file_name && IMAGEN_EXT.test(r.file_name))
          const thumbUrl = urlsFirmadas[r.id]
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
                  {esImagen && thumbUrl ? (
                    <button
                      type="button"
                      onClick={() => window.open(thumbUrl, '_blank', 'noopener,noreferrer')}
                      style={{ width: '100%', height: '100%', padding: 0, border: 0, background: 'transparent', cursor: 'pointer' }}
                      aria-label={`Ver ${r.title} en tamaño completo`}
                    >
                      <img
                        src={thumbUrl}
                        alt={r.title}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    </button>
                  ) : (
                    <div style={{ padding: 12, textAlign: 'center', display: 'grid', gap: 6 }}>
                      <span className="chip">{extensionArchivo(r.file_name)}</span>
                      <span className="mu" style={{ fontSize: '.82rem', overflowWrap: 'anywhere' }}>
                        {r.file_name ?? 'Adjunto'}
                      </span>
                      {esImagen && activo && (
                        <button
                          type="button"
                          className="btn btn-sec btn-chico"
                          disabled={cargandoThumbId === r.id}
                          onClick={() => void cargarMiniatura(r)}
                        >
                          {cargandoThumbId === r.id ? 'Cargando…' : 'Cargar miniatura'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="fila" style={{ justifyContent: 'space-between', gap: 8 }}>
                <span className={`chip ${meta?.clase ?? 'in'}`}>{meta?.label ?? r.kind}</span>
                {f && <span className="mu" style={{ fontSize: '.82rem' }}>{f}</span>}
              </div>

              <h2 style={{ fontSize: '1.45rem' }}>{r.title}</h2>
              {r.summary && <p className="mu" style={{ fontSize: '.92rem' }}>{r.summary}</p>}

              {r.body && (
                <>
                  <button
                    type="button"
                    className="btn btn-sec btn-chico"
                    onClick={() => setAbiertos((prev) => ({ ...prev, [r.id]: !prev[r.id] }))}
                  >
                    {expandido ? 'Ocultar contenido' : 'Leer contenido'}
                  </button>
                  {expandido && (
                    <p style={{ whiteSpace: 'pre-line', fontSize: '.92rem', overflowWrap: 'anywhere' }}>
                      {r.body}
                    </p>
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
    </>
  )
}
