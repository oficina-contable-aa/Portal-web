import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import StatusChip from '../../../components/StatusChip'
import Icono from '../../../components/Icono'
import ConfirmDialog from '../../../components/ConfirmDialog'
import Dialogo from '../../../components/Dialogo'
import { CONFIG } from '../../../config'
import { useAuth } from '../../../lib/auth'
import { limpiarNombre } from '../../../lib/archivos'
import { avisarDocumentos } from '../../../lib/clients'
import { abrirDocumento, formatoBytes, sePuedeVer } from '../../../lib/storage'
import { supabase } from '../../../lib/supabase'
import { fechaHora, fechaSola, type Carpeta, type Doc } from './tipos'

type Agrupar = 'period_label' | 'category' | 'none'
type Mensaje = { tipo: 'error' | 'exito'; texto: string } | null
const SIN_PERIODO = 'Sin período'
const SIN_CATEGORIA = 'Sin categoría'
const claveGrupo = (d: Doc, a: Agrupar) =>
  a === 'period_label' ? (d.period_label?.trim() || SIN_PERIODO) : a === 'category' ? (d.category || SIN_CATEGORIA) : ''
const permitido = (f: File) => CONFIG.extensionesPermitidas.some((e) => f.name.toLowerCase().endsWith(e))

type Props = {
  carpeta: Carpeta
  carpetas: Carpeta[]
  grupo: string | null
  onGrupo: (g: string | null) => void
  onCambio: () => void
  onVolver: () => void
}

// Dentro de la carpeta de un cliente: ver, subir, descargar, editar, mover y eliminar archivos.
export default function CarpetaCliente({ carpeta, carpetas, grupo, onGrupo, onCambio, onVolver }: Props) {
  const { session } = useAuth()
  const [docs, setDocs] = useState<Doc[]>([])
  const [cargando, setCargando] = useState(true)
  const [agrupar, setAgrupar] = useState<Agrupar>('period_label')
  const [busqueda, setBusqueda] = useState('')
  const [orden, setOrden] = useState<'reciente' | 'nombre' | 'tamano'>('reciente')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [mensaje, setMensaje] = useState<Mensaje>(null)
  // Subida
  const [archivos, setArchivos] = useState<File[]>([])
  const [categoria, setCategoria] = useState(CONFIG.categorias[0])
  const [periodo, setPeriodo] = useState('')
  const [avisar, setAvisar] = useState(CONFIG.avisarPorCorreo)
  const [subiendo, setSubiendo] = useState('')
  const [arrastrando, setArrastrando] = useState(false)
  const entrada = useRef<HTMLInputElement>(null)
  // Edición
  const [editando, setEditando] = useState<Doc | null>(null)
  const [ed, setEd] = useState({ titulo: '', categoria: '', periodo: '', clienteId: '' })
  const [masivo, setMasivo] = useState(false)
  const [mas, setMas] = useState({ categoria: '', periodo: '' })
  const [borrar, setBorrar] = useState<Doc[] | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const cargar = useCallback(async () => {
    const { data } = await supabase.from('documents')
      .select('id,client_id,title,category,period_label,file_name,file_path,size_bytes,created_at')
      .eq('client_id', carpeta.client_id).order('created_at', { ascending: false })
    setDocs((data as Doc[]) ?? [])
    setCargando(false)
  }, [carpeta.client_id])
  useEffect(() => { cargar() }, [cargar])

  // Al entrar en una subcarpeta, la subida ya propone su categoría o período.
  useEffect(() => {
    if (agrupar === 'category' && grupo && CONFIG.categorias.includes(grupo)) setCategoria(grupo)
    if (agrupar === 'period_label' && grupo && grupo !== SIN_PERIODO) setPeriodo(grupo)
  }, [grupo, agrupar])

  const q = busqueda.trim().toLowerCase()
  const mostrarGrupos = agrupar !== 'none' && grupo === null && !q

  const grupos = useMemo(() => {
    const m = new Map<string, Doc[]>()
    for (const d of docs) {
      const k = claveGrupo(d, agrupar)
      m.set(k, [...(m.get(k) ?? []), d])
    }
    const lista = Array.from(m.entries()).map(([nombre, items]) => ({
      nombre, items, bytes: items.reduce((s, d) => s + Number(d.size_bytes ?? 0), 0),
      ultimo: items.reduce((mx, d) => (d.created_at > mx ? d.created_at : mx), ''),
    }))
    return lista.sort((a, b) => agrupar === 'category' ? a.nombre.localeCompare(b.nombre) : b.ultimo.localeCompare(a.ultimo))
  }, [docs, agrupar])

  const visibles = useMemo(() => {
    let lista = docs
    if (q) lista = docs.filter((d) => `${d.title} ${d.file_name} ${d.category} ${d.period_label}`.toLowerCase().includes(q))
    else if (agrupar !== 'none' && grupo !== null) lista = docs.filter((d) => claveGrupo(d, agrupar) === grupo)
    return [...lista].sort((a, b) =>
      orden === 'nombre' ? a.title.localeCompare(b.title)
      : orden === 'tamano' ? Number(b.size_bytes ?? 0) - Number(a.size_bytes ?? 0)
      : b.created_at.localeCompare(a.created_at))
  }, [docs, q, agrupar, grupo, orden])

  const cambioDeVista = (a: Agrupar) => { setAgrupar(a); onGrupo(null); setSel(new Set()) }
  const alternar = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const todosMarcados = visibles.length > 0 && visibles.every((d) => sel.has(d.id))
  const marcarTodos = () => setSel(todosMarcados ? new Set() : new Set(visibles.map((d) => d.id)))
  const seleccionados = docs.filter((d) => sel.has(d.id))
  const refrescar = async () => { await cargar(); onCambio() }

  // ---------- Subir ----------
  const recibir = (lista: File[]) => {
    const buenos = lista.filter(permitido)
    const malos = lista.length - buenos.length
    if (malos > 0) setMensaje({ tipo: 'error', texto: `${malos} archivo(s) no se aceptan (tipos permitidos: ${CONFIG.extensionesPermitidas.join(', ')}).` })
    else setMensaje(null)
    if (buenos.length > 0) setArchivos((a) => [...a, ...buenos])
  }
  const soltar = (e: DragEvent) => { e.preventDefault(); setArrastrando(false); recibir(Array.from(e.dataTransfer.files)) }

  const subir = async () => {
    if (archivos.length === 0) return
    setMensaje(null)
    let ok = 0, grandes = 0, fallidos = 0
    for (let i = 0; i < archivos.length; i++) {
      const file = archivos[i]
      setSubiendo(`Subiendo ${i + 1} de ${archivos.length}: ${file.name}`)
      if (file.size > CONFIG.maxMB * 1024 * 1024) { grandes++; continue }
      const ruta = `${carpeta.client_id}/${Date.now()}-${limpiarNombre(file.name)}`
      const { error } = await supabase.storage.from('documents').upload(ruta, file, { contentType: file.type || undefined })
      if (error) { fallidos++; continue }
      const { error: e2 } = await supabase.from('documents').insert({
        client_id: carpeta.client_id, title: file.name.replace(/\.[^.]+$/, ''), category: categoria,
        period_label: periodo.trim() || null, file_path: ruta, file_name: file.name,
        size_bytes: file.size, uploaded_by: session!.user.id,
      })
      if (e2) { await supabase.storage.from('documents').remove([ruta]); fallidos++ } else ok++
    }
    let extra = ''
    if (ok > 0 && avisar && CONFIG.avisarPorCorreo) extra = ' ' + await avisarDocumentos(carpeta.client_id, ok, periodo)
    setSubiendo('')
    const problemas = grandes + fallidos
    setMensaje(problemas === 0
      ? { tipo: 'exito', texto: `${ok} archivo(s) subido(s).${extra}` }
      : { tipo: 'error', texto: `Se subieron ${ok} de ${archivos.length}.${grandes ? ` ${grandes} superan los ${CONFIG.maxMB} MB.` : ''}${fallidos ? ` ${fallidos} fallaron.` : ''}${extra}` })
    setArchivos([]); await refrescar()
  }

  // ---------- Descargar y ver ----------
  const abrir = async (d: Doc, modo: 'ver' | 'descargar') => {
    setMensaje(null)
    const e = await abrirDocumento(d.id, modo)
    if (e) setMensaje({ tipo: 'error', texto: e })
  }

  // ---------- Editar y mover ----------
  const abrirEdicion = (d: Doc) => {
    setEd({ titulo: d.title, categoria: d.category, periodo: d.period_label ?? '', clienteId: d.client_id })
    setEditando(d)
  }
  const guardarEdicion = async () => {
    if (!editando) return
    setOcupado(true)
    const cambios: Record<string, unknown> = {
      title: ed.titulo.trim() || editando.title, category: ed.categoria, period_label: ed.periodo.trim() || null,
    }
    if (ed.clienteId !== editando.client_id) {
      // Mover a otro cliente: se mueve el archivo en Storage y luego se actualiza el registro.
      const base = editando.file_path.split('/').slice(1).join('/')
      const nueva = `${ed.clienteId}/${base}`
      const { error: eMover } = await supabase.storage.from('documents').move(editando.file_path, nueva)
      if (eMover) { setOcupado(false); return setMensaje({ tipo: 'error', texto: 'No se pudo mover el archivo.' }) }
      cambios.client_id = ed.clienteId
      cambios.file_path = nueva
    }
    const { error } = await supabase.from('documents').update(cambios).eq('id', editando.id)
    if (error) {
      if (cambios.file_path) await supabase.storage.from('documents').move(cambios.file_path as string, editando.file_path) // revierte
      setOcupado(false)
      return setMensaje({ tipo: 'error', texto: 'No se pudieron guardar los cambios.' })
    }
    setOcupado(false); setEditando(null)
    setMensaje({ tipo: 'exito', texto: ed.clienteId !== editando.client_id ? 'Archivo movido a otro cliente.' : 'Cambios guardados.' })
    await refrescar()
  }

  const guardarMasivo = async () => {
    const cambios: Record<string, unknown> = {}
    if (mas.categoria) cambios.category = mas.categoria
    if (mas.periodo.trim()) cambios.period_label = mas.periodo.trim()
    if (Object.keys(cambios).length === 0) return setMasivo(false)
    setOcupado(true)
    const { error } = await supabase.from('documents').update(cambios).in('id', seleccionados.map((d) => d.id))
    setOcupado(false); setMasivo(false); setMas({ categoria: '', periodo: '' })
    setMensaje(error ? { tipo: 'error', texto: 'No se pudieron actualizar.' } : { tipo: 'exito', texto: `${seleccionados.length} archivo(s) actualizado(s).` })
    setSel(new Set()); await refrescar()
  }

  // ---------- Eliminar ----------
  const confirmarBorrado = async () => {
    const lista = borrar ?? []
    setBorrar(null)
    if (lista.length === 0) return
    const { error: eS } = await supabase.storage.from('documents').remove(lista.map((d) => d.file_path))
    if (eS) return setMensaje({ tipo: 'error', texto: 'No se pudieron borrar los archivos.' })
    const { error } = await supabase.from('documents').delete().in('id', lista.map((d) => d.id))
    setMensaje(error ? { tipo: 'error', texto: 'No se pudieron eliminar los registros.' } : { tipo: 'exito', texto: `${lista.length} archivo(s) eliminado(s).` })
    setSel(new Set()); await refrescar()
  }

  const destinos = carpetas.filter((c) => !c.archived || c.client_id === carpeta.client_id)

  return (
    <>
      <div className="tarjeta" style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap', margin: '8px 0 20px' }}>
        <Icono nombre="archivo" tam={48} />
        <div style={{ flex: '1 1 240px' }}>
          <h2 style={{ fontSize: '2rem' }}>{carpeta.company_name}</h2>
          <p className="mu">{carpeta.rif ?? 'Sin RIF'} · {carpeta.file_count} {carpeta.file_count === 1 ? 'archivo' : 'archivos'} · {formatoBytes(carpeta.total_bytes)}</p>
        </div>
        <StatusChip status={carpeta.status} />
        <button className="btn btn-sec" onClick={onVolver}>Todos los clientes</button>
      </div>

      {mensaje && <p className={mensaje.tipo === 'error' ? 'error' : 'exito'} role="status">{mensaje.texto}</p>}

      {/* Zona de subida */}
      <section aria-label="Subir archivos" className={`zona-subida${arrastrando ? ' activa' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setArrastrando(true) }} onDragLeave={() => setArrastrando(false)} onDrop={soltar}>
        <p><strong>Arrastra archivos aquí</strong> o <button type="button" className="miga" onClick={() => entrada.current?.click()}>elige desde tu computadora</button></p>
        <p className="mu" style={{ fontSize: '.9rem' }}>Máximo {CONFIG.maxMB} MB por archivo · {CONFIG.extensionesPermitidas.join(' ')}</p>
        <input ref={entrada} className="sr" type="file" multiple accept={CONFIG.extensionesPermitidas.join(',')} aria-label="Elegir archivos"
          onChange={(e) => { recibir(Array.from(e.target.files ?? [])); e.target.value = '' }} />
      </section>

      {archivos.length > 0 && (
        <div className="tarjeta" style={{ marginTop: 16 }}>
          <h3 style={{ fontSize: '1.5rem' }}>Listos para subir a {carpeta.company_name}</h3>
          <ul className="mu" style={{ margin: '8px 0 0', paddingLeft: 20 }}>
            {archivos.map((f, i) => <li key={i}>{f.name} · {formatoBytes(f.size)}</li>)}
          </ul>
          <div className="grid2">
            <div className="campo"><label htmlFor="s-cat">Categoría</label>
              <select id="s-cat" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                {CONFIG.categorias.map((c) => <option key={c}>{c}</option>)}
              </select></div>
            <div className="campo"><label htmlFor="s-per">Período (ej. 1ª quincena nov. 2026)</label>
              <input id="s-per" value={periodo} onChange={(e) => setPeriodo(e.target.value)} /></div>
          </div>
          {CONFIG.avisarPorCorreo && (
            <label className="campo-check">
              <input type="checkbox" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} />
              <span>Avisar al cliente por correo</span>
            </label>
          )}
          <div className="fila" style={{ marginTop: 16 }}>
            <button className="btn" onClick={subir} disabled={!!subiendo}>{subiendo ? 'Subiendo…' : `Subir ${archivos.length} archivo(s)`}</button>
            <button className="btn btn-sec" onClick={() => setArchivos([])} disabled={!!subiendo}>Cancelar</button>
          </div>
          {subiendo && <p className="mu" role="status" style={{ marginTop: 8 }}>{subiendo}</p>}
        </div>
      )}

      {/* Controles */}
      <div className="fila" style={{ margin: '24px 0 12px' }}>
        <div style={{ flex: '1 1 240px' }}>
          <label htmlFor="buscar-carpeta" className="sr">Buscar en esta carpeta</label>
          <input id="buscar-carpeta" type="search" placeholder="Buscar en esta carpeta" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </div>
        <div>
          <label htmlFor="agrupar" className="sr">Agrupar por</label>
          <select id="agrupar" value={agrupar} onChange={(e) => cambioDeVista(e.target.value as Agrupar)}>
            <option value="period_label">Carpetas por período</option>
            <option value="category">Carpetas por categoría</option>
            <option value="none">Todos los archivos</option>
          </select>
        </div>
        <div>
          <label htmlFor="orden-c" className="sr">Ordenar archivos</label>
          <select id="orden-c" value={orden} onChange={(e) => setOrden(e.target.value as typeof orden)}>
            <option value="reciente">Más recientes</option>
            <option value="nombre">Por nombre</option>
            <option value="tamano">Por tamaño</option>
          </select>
        </div>
      </div>

      {cargando && <p className="mu">Cargando…</p>}

      {/* Subcarpetas */}
      {!cargando && mostrarGrupos && (
        <>
          {grupos.length === 0 && <div className="tarjeta"><p className="mu">Esta carpeta está vacía. Sube el primer archivo arriba.</p></div>}
          <div className="carpetas">
            {grupos.map((g) => (
              <button key={g.nombre} className="carpeta" onClick={() => onGrupo(g.nombre)}>
                <Icono nombre="archivo" tam={36} />
                <strong>{g.nombre}</strong>
                <span className="mu">{g.items.length} {g.items.length === 1 ? 'archivo' : 'archivos'} · {formatoBytes(g.bytes)}</span>
                <span className="mu" style={{ fontSize: '.85rem' }}>Último: {fechaSola(g.ultimo)}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {/* Archivos */}
      {!cargando && !mostrarGrupos && (
        <>
          {sel.size > 0 && (
            <div className="seleccion-barra" role="region" aria-label="Acciones sobre la selección">
              <strong>{sel.size} seleccionado(s)</strong>
              <button className="btn btn-sec btn-chico" onClick={() => setMasivo(true)}>Cambiar categoría o período</button>
              <button className="btn btn-sec btn-chico" onClick={() => setBorrar(seleccionados)}>Eliminar</button>
              <button className="btn btn-sec btn-chico" onClick={() => setSel(new Set())}>Quitar selección</button>
            </div>
          )}
          <div className="tarjeta" style={{ padding: '8px 16px' }}>
            <div className="tabla-wrap">
              <table>
                <thead>
                  <tr>
                    <th><input type="checkbox" checked={todosMarcados} onChange={marcarTodos} aria-label="Marcar todos" style={{ width: 20, minHeight: 20 }} /></th>
                    <th>Archivo</th><th>Categoría</th><th>Período</th><th>Tamaño</th><th>Subido</th><th><span className="sr">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.length === 0 && <tr><td colSpan={7} className="mu">No hay archivos que mostrar.</td></tr>}
                  {visibles.map((d) => (
                    <tr key={d.id} className={sel.has(d.id) ? 'fila-sel' : undefined}>
                      <td><input type="checkbox" checked={sel.has(d.id)} onChange={() => alternar(d.id)} aria-label={`Marcar ${d.title}`} style={{ width: 20, minHeight: 20 }} /></td>
                      <td>{d.title}<br /><span className="mu" style={{ fontSize: '.85rem' }}>{d.file_name}</span></td>
                      <td className="mu">{d.category}</td>
                      <td className="mu">{d.period_label ?? '—'}</td>
                      <td className="mu">{formatoBytes(d.size_bytes)}</td>
                      <td className="mu">{fechaHora(d.created_at)}</td>
                      <td>
                        <div className="fila">
                          {sePuedeVer(d.file_name ?? d.file_path) && <button className="btn btn-sec btn-chico" onClick={() => abrir(d, 'ver')}>Ver</button>}
                          <button className="btn btn-chico" onClick={() => abrir(d, 'descargar')}>Descargar</button>
                          <button className="btn btn-sec btn-chico" onClick={() => abrirEdicion(d)}>Editar</button>
                          <button className="btn btn-sec btn-chico" onClick={() => setBorrar([d])}>Eliminar</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Editar / mover un archivo */}
      <Dialogo abierto={!!editando} titulo="Editar archivo" onCerrar={() => setEditando(null)}>
        <div className="campo"><label htmlFor="e-titulo">Nombre</label>
          <input id="e-titulo" value={ed.titulo} onChange={(e) => setEd({ ...ed, titulo: e.target.value })} /></div>
        <div className="campo"><label htmlFor="e-cat">Categoría</label>
          <select id="e-cat" value={ed.categoria} onChange={(e) => setEd({ ...ed, categoria: e.target.value })}>
            {Array.from(new Set([...CONFIG.categorias, ed.categoria])).map((c) => <option key={c}>{c}</option>)}
          </select></div>
        <div className="campo"><label htmlFor="e-per">Período</label>
          <input id="e-per" value={ed.periodo} onChange={(e) => setEd({ ...ed, periodo: e.target.value })} /></div>
        <div className="campo"><label htmlFor="e-cli">Cliente (cambiarlo mueve el archivo a su carpeta)</label>
          <select id="e-cli" value={ed.clienteId} onChange={(e) => setEd({ ...ed, clienteId: e.target.value })}>
            {destinos.map((c) => <option key={c.client_id} value={c.client_id}>{c.company_name}</option>)}
          </select></div>
        <div className="fila" style={{ marginTop: 20, justifyContent: 'flex-end' }}>
          <button className="btn btn-sec" onClick={() => setEditando(null)}>Cancelar</button>
          <button className="btn" onClick={guardarEdicion} disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </Dialogo>

      {/* Cambio masivo */}
      <Dialogo abierto={masivo} titulo={`Cambiar ${sel.size} archivo(s)`} onCerrar={() => setMasivo(false)}>
        <p className="mu">Deja en blanco lo que no quieras cambiar.</p>
        <div className="campo"><label htmlFor="m-cat">Categoría</label>
          <select id="m-cat" value={mas.categoria} onChange={(e) => setMas({ ...mas, categoria: e.target.value })}>
            <option value="">No cambiar</option>
            {CONFIG.categorias.map((c) => <option key={c}>{c}</option>)}
          </select></div>
        <div className="campo"><label htmlFor="m-per">Período</label>
          <input id="m-per" value={mas.periodo} onChange={(e) => setMas({ ...mas, periodo: e.target.value })} placeholder="No cambiar" /></div>
        <div className="fila" style={{ marginTop: 20, justifyContent: 'flex-end' }}>
          <button className="btn btn-sec" onClick={() => setMasivo(false)}>Cancelar</button>
          <button className="btn" onClick={guardarMasivo} disabled={ocupado}>Aplicar</button>
        </div>
      </Dialogo>

      <ConfirmDialog abierto={!!borrar} titulo="Eliminar archivos"
        texto={`Se eliminará${(borrar?.length ?? 0) === 1 ? ' 1 archivo' : `n ${borrar?.length ?? 0} archivos`} de ${carpeta.company_name}. No se puede deshacer.`}
        botonTexto="Eliminar" peligro onConfirmar={confirmarBorrado} onCancelar={() => setBorrar(null)} />
    </>
  )
}
