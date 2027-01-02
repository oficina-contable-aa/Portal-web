import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { CONFIG, TIPOS_RECURSO, type TipoRecurso } from '../../config'
import { limpiarNombre } from '../../lib/archivos'

type Recurso = {
  id: string
  kind: TipoRecurso
  title: string
  summary: string | null
  body: string | null
  file_path: string | null
  file_name: string | null
  published: boolean
  published_at: string | null
}
type Form = {
  id: string | null
  kind: TipoRecurso
  title: string
  summary: string
  body: string
  published: boolean
  file_path: string | null
  file_name: string | null
  published_at: string | null
  archivo: File | null
  quitarArchivo: boolean
}

const IMAGEN_EXT = /\.(png|jpe?g|webp|gif|avif)$/i

const vacio: Form = {
  id: null,
  kind: 'guia',
  title: '',
  summary: '',
  body: '',
  published: false,
  file_path: null,
  file_name: null,
  published_at: null,
  archivo: null,
  quitarArchivo: false,
}

// Pestaña "Recursos": artículos, normativas, plantillas y guías para los clientes.
export default function AdminResources() {
  const { session } = useAuth()
  const [lista, setLista] = useState<Recurso[]>([])
  const [f, setF] = useState<Form>(vacio)
  const [claveArchivo, setClaveArchivo] = useState(0)
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [abriendoId, setAbriendoId] = useState<string | null>(null)
  const [miniaturas, setMiniaturas] = useState<Record<string, string>>({})
  const [visor, setVisor] = useState<{ titulo: string; src: string } | null>(null)
  const visorRef = useRef<HTMLDialogElement>(null)

  const cargar = useCallback(async () => {
    const { data } = await supabase
      .from('resources')
      .select('id,kind,title,summary,body,file_path,file_name,published,published_at')
      .order('created_at', { ascending: false })
    const rows = (data as Recurso[]) ?? []
    setLista(rows)

    // Precargar miniaturas firmadas para imágenes adjuntas
    const imagenes = rows.filter((r) => r.file_path && r.file_name && IMAGEN_EXT.test(r.file_name))
    if (imagenes.length > 0) {
      const entradas = await Promise.all(
        imagenes.map(async (r) => {
          const { data: signed } = await supabase.storage
            .from('resources')
            .createSignedUrl(r.file_path!, 300)
          return signed?.signedUrl ? ([r.id, signed.signedUrl] as const) : null
        }),
      )
      const mapa: Record<string, string> = {}
      for (const par of entradas) {
        if (par) mapa[par[0]] = par[1]
      }
      setMiniaturas(mapa)
    } else {
      setMiniaturas({})
    }
  }, [])

  useEffect(() => {
    void cargar()
  }, [cargar])

  useEffect(() => {
    const d = visorRef.current
    if (!d) return
    if (visor && !d.open) d.showModal()
    if (!visor && d.open) d.close()
  }, [visor])

  const verArchivo = async (r: Recurso) => {
    if (!r.file_path) return
    setMensaje(null)
    setAbriendoId(r.id)
    const { data, error } = await supabase.storage
      .from('resources')
      .createSignedUrl(r.file_path, 120)
    setAbriendoId(null)

    if (error || !data?.signedUrl) {
      return setMensaje({ tipo: 'error', texto: 'No se pudo abrir el archivo adjunto.' })
    }

    if (r.file_name && IMAGEN_EXT.test(r.file_name)) {
      setVisor({ titulo: r.title, src: data.signedUrl })
      return
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  const editar = (r: Recurso) => {
    setMensaje(null)
    setClaveArchivo((n) => n + 1)
    setF({
      id: r.id,
      kind: r.kind,
      title: r.title,
      summary: r.summary ?? '',
      body: r.body ?? '',
      published: r.published,
      file_path: r.file_path,
      file_name: r.file_name,
      published_at: r.published_at,
      archivo: null,
      quitarArchivo: false,
    })
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })
  }

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    setMensaje(null)
    if (f.archivo && f.archivo.size > CONFIG.maxMB * 1024 * 1024) {
      return setMensaje({ tipo: 'error', texto: `El archivo supera los ${CONFIG.maxMB} MB.` })
    }
    setGuardando(true)
    let file_path = f.quitarArchivo ? null : f.file_path
    let file_name = f.quitarArchivo ? null : f.file_name
    const anterior = f.file_path
    if (f.archivo) {
      const ruta = `${Date.now()}-${limpiarNombre(f.archivo.name)}`
      const { error } = await supabase.storage
        .from('resources')
        .upload(ruta, f.archivo, { contentType: f.archivo.type || undefined })
      if (error) {
        setGuardando(false)
        return setMensaje({ tipo: 'error', texto: 'No se pudo subir el archivo.' })
      }
      file_path = ruta
      file_name = f.archivo.name
    }
    const ahora = new Date().toISOString()
    const datos = {
      kind: f.kind,
      title: f.title.trim(),
      summary: f.summary.trim() || null,
      body: f.body.trim() || null,
      file_path,
      file_name,
      published: f.published,
      published_at: f.published ? (f.published_at ?? ahora) : null,
      author_id: session!.user.id,
      updated_at: ahora,
    }
    const { error } = f.id
      ? await supabase.from('resources').update(datos).eq('id', f.id)
      : await supabase.from('resources').insert(datos)
    if (error) {
      if (f.archivo && file_path) await supabase.storage.from('resources').remove([file_path])
      setGuardando(false)
      return setMensaje({ tipo: 'error', texto: 'No se pudo guardar el recurso.' })
    }
    if (anterior && anterior !== file_path) await supabase.storage.from('resources').remove([anterior])
    setGuardando(false)
    setMensaje({ tipo: 'exito', texto: f.published ? 'Recurso guardado y publicado.' : 'Recurso guardado como borrador.' })
    setF(vacio)
    setClaveArchivo((n) => n + 1)
    void cargar()
  }

  const alternar = async (r: Recurso) => {
    const { error } = await supabase
      .from('resources')
      .update({
        published: !r.published,
        published_at: !r.published ? (r.published_at ?? new Date().toISOString()) : null,
      })
      .eq('id', r.id)
    setMensaje(error ? { tipo: 'error', texto: 'No se pudo cambiar.' } : null)
    void cargar()
  }

  const eliminar = async (r: Recurso) => {
    if (!window.confirm(`¿Eliminar "${r.title}"? No se puede deshacer.`)) return
    if (r.file_path) await supabase.storage.from('resources').remove([r.file_path])
    const { error } = await supabase.from('resources').delete().eq('id', r.id)
    setMensaje(error ? { tipo: 'error', texto: 'No se pudo eliminar.' } : { tipo: 'exito', texto: 'Recurso eliminado.' })
    void cargar()
  }

  const avisoRecursos =
    (CONFIG as { avisoRecursos?: string }).avisoRecursos ??
    'Publica aquí guías, plantillas y avisos normativos para clientes activos.'

  return (
    <>
      <h1 style={{ fontSize: '2.6rem', marginBottom: 8 }}>Recursos</h1>
      <p className="tarjeta aviso-legal" role="note">{avisoRecursos}</p>
      <p className="mu">Los recursos en borrador no los ve ningún cliente. Solo los clientes con cuenta activa ven los publicados.</p>
      {mensaje && <p className={mensaje.tipo === 'error' ? 'error' : 'exito'} role="status">{mensaje.texto}</p>}

      <div className="tarjeta" style={{ padding: '8px 16px', margin: '16px 0 32px' }}>
        <div className="tabla-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ position: 'static' }}>Título</th>
                <th style={{ position: 'static' }}>Tipo</th>
                <th style={{ position: 'static' }}>Archivo</th>
                <th style={{ position: 'static' }}>Estado</th>
                <th style={{ position: 'static' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {lista.length === 0 && (
                <tr><td colSpan={5} className="mu">Aún no hay recursos. Crea el primero abajo.</td></tr>
              )}
              {lista.map((r) => {
                const meta = TIPOS_RECURSO[r.kind]
                const thumb = miniaturas[r.id]
                return (
                  <tr key={r.id}>
                    <td style={{ overflowWrap: 'anywhere' }}>{r.title}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span className={`chip ${meta?.clase ?? ''}`}>{meta?.label ?? r.kind}</span>
                    </td>
                    <td className="mu" style={{ overflowWrap: 'anywhere' }}>
                      {r.file_path ? (
                        <div className="fila" style={{ gap: 8, flexWrap: 'nowrap', alignItems: 'center' }}>
                          {thumb && (
                            <button
                              type="button"
                              onClick={() => setVisor({ titulo: r.title, src: thumb })}
                              style={{ padding: 0, border: '1px solid var(--ln)', borderRadius: 6, overflow: 'hidden', width: 44, height: 32, flexShrink: 0, cursor: 'zoom-in', background: 'var(--bg)' }}
                              aria-label={`Ver vista previa de ${r.title}`}
                            >
                              <img src={thumb} alt={r.title} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                            </button>
                          )}
                          <span>{r.file_name ?? 'Adjunto'}</span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span className={`chip ${r.published ? 'ok' : 'wa'}`}>{r.published ? 'Publicado' : 'Borrador'}</span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div className="fila" style={{ flexWrap: 'nowrap', gap: 6 }}>
                        {r.file_path && (
                          <button
                            type="button"
                            className="btn btn-sec btn-chico"
                            disabled={abriendoId === r.id}
                            onClick={() => void verArchivo(r)}
                          >
                            {abriendoId === r.id ? 'Abriendo…' : 'Ver'}
                          </button>
                        )}
                        <button type="button" className="btn btn-sec btn-chico" onClick={() => editar(r)}>Editar</button>
                        <button type="button" className="btn btn-sec btn-chico" onClick={() => void alternar(r)}>
                          {r.published ? 'Despublicar' : 'Publicar'}
                        </button>
                        <button type="button" className="btn btn-sec btn-chico" onClick={() => void eliminar(r)}>Eliminar</button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <form className="tarjeta tarjeta-accion" onSubmit={(e) => void guardar(e)}>
        <h2 style={{ fontSize: '1.9rem' }}>{f.id ? 'Editar recurso' : 'Nuevo recurso'}</h2>
        <div className="grid2">
          <div className="campo">
            <label htmlFor="r-titulo">Título</label>
            <input id="r-titulo" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </div>
          <div className="campo">
            <label htmlFor="r-tipo">Tipo</label>
            <select id="r-tipo" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as TipoRecurso })}>
              {(Object.keys(TIPOS_RECURSO) as TipoRecurso[]).map((k) => (
                <option key={k} value={k}>{TIPOS_RECURSO[k]?.label ?? k}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="campo">
          <label htmlFor="r-resumen">Resumen (una o dos frases)</label>
          <input id="r-resumen" value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} />
        </div>
        <div className="campo">
          <label htmlFor="r-cuerpo">Contenido (texto; los saltos de línea se respetan)</label>
          <textarea id="r-cuerpo" style={{ minHeight: 180 }} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
        </div>
        <div className="campo">
          <label htmlFor="r-archivo">Archivo adjunto (opcional, máx. {CONFIG.maxMB} MB)</label>
          <input id="r-archivo" key={claveArchivo} type="file" onChange={(e) => setF({ ...f, archivo: e.target.files?.[0] ?? null })} />
          {f.file_name && !f.quitarArchivo && (
            <span className="ayuda">Archivo actual: {f.file_name}. Si eliges otro, lo reemplaza.</span>
          )}
        </div>
        {f.file_name && (
          <label className="campo-check">
            <input type="checkbox" checked={f.quitarArchivo} onChange={(e) => setF({ ...f, quitarArchivo: e.target.checked })} />
            <span>Quitar el archivo actual</span>
          </label>
        )}
        <label className="campo-check">
          <input type="checkbox" checked={f.published} onChange={(e) => setF({ ...f, published: e.target.checked })} />
          <span>Publicar (visible para clientes activos)</span>
        </label>
        <div className="fila" style={{ marginTop: 20 }}>
          <button type="submit" className="btn" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar recurso'}</button>
          {f.id && (
            <button type="button" className="btn btn-sec" onClick={() => { setF(vacio); setClaveArchivo((n) => n + 1) }}>
              Cancelar edición
            </button>
          )}
        </div>
      </form>

      {/* Visor de imagen para la administradora */}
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
