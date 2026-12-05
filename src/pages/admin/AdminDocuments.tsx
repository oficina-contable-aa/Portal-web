import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { avisarDocumentos } from '../../lib/clients'
import { CONFIG } from '../../config'

type Cliente = { id: string; company_name: string | null }
type Doc = { id: string; title: string; category: string; period_label: string | null; file_path: string; created_at: string }

const ACEPTA = '.pdf,.xlsx,.xls'
// Quita acentos y caracteres raros del nombre del archivo (Storage no los admite bien)
const limpiar = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '_')

export default function AdminDocuments() {
  const { session } = useAuth()
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [clienteId, setClienteId] = useState('')
  const [docs, setDocs] = useState<Doc[]>([])
  const [categoria, setCategoria] = useState(CONFIG.categorias[0])
  const [periodo, setPeriodo] = useState('')
  const [archivos, setArchivos] = useState<File[]>([])
  const [claveInput, setClaveInput] = useState(0) // para vaciar el selector de archivos
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [avisar, setAvisar] = useState(CONFIG.avisarPorCorreo)

  useEffect(() => {
    supabase.from('profiles').select('id,company_name').eq('role', 'client').order('company_name')
      .then(({ data }) => setClientes((data as Cliente[]) ?? []))
  }, [])

  const cargarDocs = useCallback(async () => {
    if (!clienteId) return setDocs([])
    const { data } = await supabase.from('documents')
      .select('id,title,category,period_label,file_path,created_at')
      .eq('client_id', clienteId).order('created_at', { ascending: false })
    setDocs((data as Doc[]) ?? [])
  }, [clienteId])
  useEffect(() => { cargarDocs() }, [cargarDocs])

  const subirArchivo = async (file: File) => {
    const ruta = `${clienteId}/${Date.now()}-${limpiar(file.name)}`
    const { error } = await supabase.storage.from('documents').upload(ruta, file, { contentType: file.type || undefined })
    return error ? null : ruta
  }

  const subir = async (e: FormEvent) => {
    e.preventDefault()
    if (!clienteId || archivos.length === 0) return
    setMensaje(null); setOcupado(true)
    let ok = 0
    let rechazados = 0
    for (const file of archivos) {
      if (file.size > CONFIG.maxMB * 1024 * 1024) { rechazados++; continue } // demasiado grande
      const ruta = await subirArchivo(file)
      if (!ruta) continue
      const { error } = await supabase.from('documents').insert({
        client_id: clienteId, title: file.name.replace(/\.[^.]+$/, ''), category: categoria,
        period_label: periodo || null, file_path: ruta, file_name: file.name,
        size_bytes: file.size, uploaded_by: session!.user.id,
      })
      if (error) await supabase.storage.from('documents').remove([ruta])
      else ok++
    }
    let extra = ''
    if (ok > 0 && avisar && CONFIG.avisarPorCorreo) extra = ' ' + await avisarDocumentos(clienteId, ok, periodo)
    setOcupado(false)
    setMensaje(ok === archivos.length
      ? { tipo: 'exito', texto: `${ok} documento(s) subido(s).${extra}` }
      : { tipo: 'error', texto: `Se subieron ${ok} de ${archivos.length}.${rechazados ? ` ${rechazados} superan los ${CONFIG.maxMB} MB.` : ''} Revisa los demás e intenta de nuevo.${extra}` })
    setArchivos([]); setClaveInput((n) => n + 1); cargarDocs()
  }

  const reemplazar = async (doc: Doc, file: File | undefined) => {
    if (!file) return
    setMensaje(null)
    const ruta = await subirArchivo(file)
    if (!ruta) return setMensaje({ tipo: 'error', texto: 'No se pudo subir el archivo nuevo.' })
    const { error } = await supabase.from('documents')
      .update({ file_path: ruta, file_name: file.name, size_bytes: file.size }).eq('id', doc.id)
    if (error) {
      await supabase.storage.from('documents').remove([ruta])
      return setMensaje({ tipo: 'error', texto: 'No se pudo reemplazar el documento.' })
    }
    await supabase.storage.from('documents').remove([doc.file_path]) // borra el archivo anterior
    setMensaje({ tipo: 'exito', texto: 'Documento reemplazado.' }); cargarDocs()
  }

  const eliminar = async (doc: Doc) => {
    if (!window.confirm(`¿Eliminar "${doc.title}"? Esta acción no se puede deshacer.`)) return
    await supabase.storage.from('documents').remove([doc.file_path])
    const { error } = await supabase.from('documents').delete().eq('id', doc.id)
    setMensaje(error ? { tipo: 'error', texto: 'No se pudo eliminar.' } : { tipo: 'exito', texto: 'Documento eliminado.' })
    cargarDocs()
  }

  return (
    <>
      <h1 style={{ fontSize: '2.6rem', marginBottom: 16 }}>Documentos</h1>
      {mensaje && <p className={mensaje.tipo === 'error' ? 'error' : 'exito'} role="status">{mensaje.texto}</p>}

      <form className="tarjeta" onSubmit={subir} style={{ margin: '16px 0 32px' }}>
        <h2 style={{ fontSize: '1.9rem' }}>Subir documentos quincenales</h2>
        <div className="grid2">
          <div className="campo">
            <label htmlFor="d-cliente">Cliente</label>
            <select id="d-cliente" required value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
              <option value="">Elige un cliente…</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.company_name}</option>)}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="d-cat">Categoría</label>
            <select id="d-cat" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              {CONFIG.categorias.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="d-per">Período (ej. 1ª quincena nov. 2026)</label>
            <input id="d-per" value={periodo} onChange={(e) => setPeriodo(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="d-arch">Archivos (PDF o Excel, máx. {CONFIG.maxMB} MB c/u)</label>
            <input id="d-arch" key={claveInput} type="file" multiple accept={ACEPTA}
              onChange={(e) => setArchivos(Array.from(e.target.files ?? []))} />
          </div>
        </div>
        {CONFIG.avisarPorCorreo && (
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 16 }}>
            <input type="checkbox" style={{ width: 22, minHeight: 22 }} checked={avisar} onChange={(e) => setAvisar(e.target.checked)} />
            Avisar al cliente por correo
          </label>
        )}
        <button className="btn" style={{ marginTop: 24 }} disabled={ocupado || !clienteId || archivos.length === 0}>
          {ocupado ? 'Subiendo…' : 'Subir documentos'}
        </button>
      </form>

      {clienteId && (
        <div className="tarjeta" style={{ padding: '8px 16px' }}>
          <div className="tabla-wrap">
            <table>
              <thead><tr><th>Documento</th><th>Categoría</th><th>Período</th><th><span className="sr">Acciones</span></th></tr></thead>
              <tbody>
                {docs.length === 0 && <tr><td colSpan={4} className="mu">Este cliente aún no tiene documentos.</td></tr>}
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td>{d.title}</td>
                    <td className="mu">{d.category}</td>
                    <td className="mu">{d.period_label ?? '—'}</td>
                    <td>
                      <div className="fila">
                        <label className="btn btn-sec btn-chico">
                          Reemplazar
                          <input className="sr" type="file" accept={ACEPTA} onChange={(e) => { reemplazar(d, e.target.files?.[0]); e.target.value = '' }} />
                        </label>
                        <button className="btn btn-sec btn-chico" onClick={() => eliminar(d)}>Eliminar</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  )
}
