import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { TIPOS_CAMPO, slug, type Campo, type TipoCampo } from '../../lib/forms'

type Plantilla = { id: string; name: string; client_type: string | null; version: number; fields: Campo[]; active: boolean }
type CampoEditor = Campo & { opcionesTexto: string }
type Borrador = { name: string; client_type: string; campos: CampoEditor[]; desde: string | null }

const aEditor = (c: Campo): CampoEditor => ({ ...c, opcionesTexto: (c.options ?? []).join(', ') })
const campoNuevo = (): CampoEditor => ({ key: '', label: '', type: 'number', required: false, opcionesTexto: '' })

// Pestaña "Formularios": plantillas con campos configurables y versiones.
export default function AdminTemplates() {
  const { session } = useAuth()
  const [lista, setLista] = useState<Plantilla[]>([])
  const [b, setB] = useState<Borrador | null>(null)
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null)
  const [guardando, setGuardando] = useState(false)

  const cargar = useCallback(async () => {
    const { data } = await supabase.from('form_templates').select('id,name,client_type,version,fields,active')
      .order('name').order('version', { ascending: false })
    setLista((data as Plantilla[]) ?? [])
  }, [])
  useEffect(() => { cargar() }, [cargar])

  const nueva = () => { setMensaje(null); setB({ name: '', client_type: '', campos: [campoNuevo()], desde: null }) }
  const editar = (p: Plantilla) => {
    setMensaje(null)
    setB({ name: p.name, client_type: p.client_type ?? '', campos: p.fields.map(aEditor), desde: `${p.name} (v${p.version})` })
  }

  const cambiarCampo = (i: number, parte: Partial<CampoEditor>) =>
    b && setB({ ...b, campos: b.campos.map((c, k) => (k === i ? { ...c, ...parte } : c)) })
  const mover = (i: number, d: -1 | 1) => {
    if (!b) return
    const j = i + d
    if (j < 0 || j >= b.campos.length) return
    const campos = [...b.campos];
    [campos[i], campos[j]] = [campos[j], campos[i]]
    setB({ ...b, campos })
  }

  const guardar = async () => {
    if (!b) return
    setMensaje(null)
    const nombre = b.name.trim()
    if (!nombre) return setMensaje({ tipo: 'error', texto: 'Escribe el nombre del formulario.' })
    if (b.campos.length === 0) return setMensaje({ tipo: 'error', texto: 'Agrega al menos un campo.' })
    const usadas = new Set<string>()
    const campos: Campo[] = []
    for (const c of b.campos) {
      const label = c.label.trim()
      if (!label) return setMensaje({ tipo: 'error', texto: 'Todos los campos necesitan una etiqueta.' })
      const opciones = c.opcionesTexto.split(',').map((o) => o.trim()).filter(Boolean)
      if (c.type === 'select' && opciones.length === 0) return setMensaje({ tipo: 'error', texto: `"${label}" necesita al menos una opción.` })
      // La clave se conserva al editar (así no se pierden respuestas de versiones anteriores).
      const base = c.key || slug(label)
      let key = base, n = 2
      while (usadas.has(key)) key = `${base}_${n++}`
      usadas.add(key)
      campos.push({
        key, label, type: c.type, required: !!c.required,
        ...(c.type === 'select' ? { options: opciones } : {}), ...(c.help?.trim() ? { help: c.help.trim() } : {}),
      })
    }
    const version = Math.max(0, ...lista.filter((p) => p.name === nombre).map((p) => p.version)) + 1
    setGuardando(true)
    const { error } = await supabase.from('form_templates').insert({
      name: nombre, client_type: b.client_type.trim() || null, version, fields: campos, active: true, created_by: session!.user.id,
    })
    if (error) { setGuardando(false); return setMensaje({ tipo: 'error', texto: 'No se pudo guardar el formulario.' }) }
    // Las versiones anteriores del mismo formulario dejan de ofrecerse para períodos nuevos.
    await supabase.from('form_templates').update({ active: false }).eq('name', nombre).lt('version', version)
    setGuardando(false)
    setMensaje({ tipo: 'exito', texto: `Formulario guardado como versión ${version}.` })
    setB(null); cargar()
  }

  const alternar = async (p: Plantilla) => {
    const { error } = await supabase.from('form_templates').update({ active: !p.active }).eq('id', p.id)
    setMensaje(error ? { tipo: 'error', texto: 'No se pudo cambiar.' } : null); cargar()
  }
  const eliminar = async (p: Plantilla) => {
    if (!window.confirm(`¿Eliminar "${p.name}" (v${p.version})? Los períodos que lo usan se quedarán sin formulario.`)) return
    const { error } = await supabase.from('form_templates').delete().eq('id', p.id)
    setMensaje(error ? { tipo: 'error', texto: 'No se pudo eliminar.' } : { tipo: 'exito', texto: 'Formulario eliminado.' }); cargar()
  }

  return (
    <>
      <div className="fila" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <h1 style={{ fontSize: '2.6rem' }}>Formularios</h1>
        <button className="btn" onClick={nueva}>Nuevo formulario</button>
      </div>
      <p className="mu">
        Aquí defines qué datos pide el portal a cada tipo de cliente. Al guardar un cambio se crea una versión nueva; los períodos ya abiertos
        siguen con la versión que tenían. El "tipo de cliente" debe coincidir con el que escribas en la lista de clientes.
      </p>
      {mensaje && <p className={mensaje.tipo === 'error' ? 'error' : 'exito'} role="status">{mensaje.texto}</p>}

      <div className="tarjeta" style={{ padding: '8px 16px', margin: '16px 0 32px' }}>
        <div className="tabla-wrap">
          <table>
            <thead><tr><th>Formulario</th><th>Tipo de cliente</th><th>Campos</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>
              {lista.length === 0 && <tr><td colSpan={5} className="mu">Aún no hay formularios. Ejecuta phase2.sql o crea uno nuevo.</td></tr>}
              {lista.map((p) => (
                <tr key={p.id}>
                  <td>{p.name} <span className="mu">v{p.version}</span></td>
                  <td className="mu">{p.client_type ?? 'Todos'}</td>
                  <td className="mu">{p.fields.length}</td>
                  <td><span className={`chip ${p.active ? 'ok' : 'wa'}`}>{p.active ? 'Activo' : 'Inactivo'}</span></td>
                  <td>
                    <div className="fila">
                      <button className="btn btn-sec btn-chico" onClick={() => editar(p)}>Editar (nueva versión)</button>
                      <button className="btn btn-sec btn-chico" onClick={() => alternar(p)}>{p.active ? 'Desactivar' : 'Activar'}</button>
                      <button className="btn btn-sec btn-chico" onClick={() => eliminar(p)}>Eliminar</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {b && (
        <section className="tarjeta" aria-label="Editor de formulario">
          <h2 style={{ fontSize: '1.9rem' }}>{b.desde ? `Editando ${b.desde}` : 'Nuevo formulario'}</h2>
          <div className="grid2">
            <div className="campo"><label htmlFor="t-nombre">Nombre del formulario</label>
              <input id="t-nombre" value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} /></div>
            <div className="campo"><label htmlFor="t-tipo">Tipo de cliente (vacío = todos)</label>
              <input id="t-tipo" value={b.client_type} onChange={(e) => setB({ ...b, client_type: e.target.value })} /></div>
          </div>

          <h3 style={{ fontSize: '1.5rem', margin: '24px 0 4px' }}>Campos</h3>
          {b.campos.map((c, i) => (
            <fieldset className="campo-editor" key={i}>
              <legend className="sr">Campo {i + 1}</legend>
              <div className="grid2">
                <div className="campo"><label htmlFor={`c-l-${i}`}>Etiqueta (lo que ve el cliente)</label>
                  <input id={`c-l-${i}`} value={c.label} onChange={(e) => cambiarCampo(i, { label: e.target.value })} /></div>
                <div className="campo"><label htmlFor={`c-t-${i}`}>Tipo</label>
                  <select id={`c-t-${i}`} value={c.type} onChange={(e) => cambiarCampo(i, { type: e.target.value as TipoCampo })}>
                    {TIPOS_CAMPO.map((t) => <option key={t.valor} value={t.valor}>{t.nombre}</option>)}
                  </select></div>
                {c.type === 'select' && (
                  <div className="campo"><label htmlFor={`c-o-${i}`}>Opciones (separadas por coma)</label>
                    <input id={`c-o-${i}`} value={c.opcionesTexto} onChange={(e) => cambiarCampo(i, { opcionesTexto: e.target.value })} /></div>
                )}
                <div className="campo"><label htmlFor={`c-h-${i}`}>Ayuda (opcional)</label>
                  <input id={`c-h-${i}`} value={c.help ?? ''} onChange={(e) => cambiarCampo(i, { help: e.target.value })} /></div>
              </div>
              <div className="fila" style={{ marginTop: 12, justifyContent: 'space-between' }}>
                <label className="campo-check" style={{ margin: 0 }}>
                  <input type="checkbox" checked={!!c.required} onChange={(e) => cambiarCampo(i, { required: e.target.checked })} />
                  <span>Obligatorio</span>
                </label>
                <div className="fila">
                  <button type="button" className="btn btn-sec btn-chico" onClick={() => mover(i, -1)} disabled={i === 0}>Subir</button>
                  <button type="button" className="btn btn-sec btn-chico" onClick={() => mover(i, 1)} disabled={i === b.campos.length - 1}>Bajar</button>
                  <button type="button" className="btn btn-sec btn-chico" onClick={() => setB({ ...b, campos: b.campos.filter((_, k) => k !== i) })}>Quitar</button>
                </div>
              </div>
            </fieldset>
          ))}
          <div className="fila" style={{ marginTop: 16 }}>
            <button type="button" className="btn btn-sec" onClick={() => setB({ ...b, campos: [...b.campos, campoNuevo()] })}>Agregar campo</button>
            <button type="button" className="btn" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar como versión nueva'}</button>
            <button type="button" className="btn btn-sec" onClick={() => setB(null)}>Cancelar</button>
          </div>
        </section>
      )}
    </>
  )
}
