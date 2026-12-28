import { useEffect, useMemo, useState } from 'react'
import { CONFIG, TIPOS_RECURSO, type TipoRecurso } from '../../config'
import type { Perfil } from '../../lib/auth'
import { mensajeDeFuncion, supabase } from '../../lib/supabase'

type Recurso = {
  id: string; kind: TipoRecurso; title: string; summary: string | null
  body: string | null; file_name: string | null; file_path: string | null; published_at: string | null
}

// Pestaña "Recursos": artículos, normativas, plantillas y guías que publica la oficina.
export default function ClientResources({ perfil }: { perfil: Perfil }) {
  const [recursos, setRecursos] = useState<Recurso[]>([])
  const [cargando, setCargando] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [tipo, setTipo] = useState<'todos' | TipoRecurso>('todos')
  const [mensaje, setMensaje] = useState('')
  const activo = perfil?.status === 'active'

  useEffect(() => {
    supabase.from('resources').select('id,kind,title,summary,body,file_name,file_path,published_at')
      .eq('published', true).order('published_at', { ascending: false })
      .then(({ data }) => { setRecursos((data as Recurso[]) ?? []); setCargando(false) })
  }, [])

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return recursos.filter((r) => (tipo === 'todos' || r.kind === tipo) &&
      (!q || `${r.title} ${r.summary ?? ''} ${r.body ?? ''}`.toLowerCase().includes(q)))
  }, [recursos, busqueda, tipo])

  const descargar = async (id: string) => {
    setMensaje('')
    const { data, error } = await supabase.functions.invoke('download-resource', { body: { resourceId: id } })
    if (error || !data?.url) return setMensaje(await mensajeDeFuncion(error, 'No se pudo descargar el archivo.'))
    window.location.assign(data.url)
  }

  const avisoRecursos =
    (CONFIG as { avisoRecursos?: string }).avisoRecursos ??
    'Publicaciones informativas y plantillas de referencia de la oficina.'

  return (
    <>
      <h1 style={{ fontSize: '2.8rem', margin: '8px 0 8px' }}>Cartelera Informatva</h1>
      <p className="mu" style={{ marginBottom: 16 }}>Comunicados, normativas explicadas, plantillas e instructivos de la oficina.</p>
      <p className="tarjeta aviso-legal" role="note">{avisoRecursos}</p>
      {!activo && <p className="error" role="alert">El centro de recursos está disponible para cuentas activas. Comunícate con la oficina.</p>}
      {mensaje && <p className="error" role="alert">{mensaje}</p>}

      <div className="fila" style={{ marginBottom: 16 }}>
        <div style={{ flex: '1 1 240px' }}>
          <label htmlFor="buscar-r" className="sr">Buscar recursos</label>
          <input id="buscar-r" type="search" placeholder="Buscar por título o contenido" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </div>
        <div className="fila" role="group" aria-label="Filtrar por tipo">
          {(['todos', ...Object.keys(TIPOS_RECURSO)] as ('todos' | TipoRecurso)[]).map((t) => (
            <button
              key={t}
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
      {!cargando && visibles.length === 0 && <div className="tarjeta"><p className="mu">No hay recursos para mostrar.</p></div>}
      {visibles.map((r) => {
        const meta = TIPOS_RECURSO[r.kind]
        return (
          <details className="recurso" key={r.id}>
            <summary>
              <span className={`chip ${meta?.clase ?? 'in'}`}>{meta?.label ?? r.kind}</span>
              <span>{r.title}</span>
            </summary>
            <div className="recurso-cuerpo">
              {r.summary && <p className="mu" style={{ marginBottom: 12 }}>{r.summary}</p>}
              {r.body && <p>{r.body}</p>}
              {r.file_path && (
                <p style={{ marginTop: 14 }}>
                  <button className="btn btn-chico" disabled={!activo} onClick={() => descargar(r.id)}>
                    Descargar {r.file_name ?? 'archivo'}
                  </button>
                </p>
              )}
            </div>
          </details>
        )
      })}
    </>
  )
}
