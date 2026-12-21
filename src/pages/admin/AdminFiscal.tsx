import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { descargarCSV } from '../../lib/csv'
import { EstadoChip, VencimientoChip } from '../../components/PeriodoChip'
import { CONFIG, ESTADOS_PERIODO, type EstadoPeriodo } from '../../config'
import { diasPara, estadoVencimiento, fechaCorta, vencimientoPara, type Vencimiento } from '../../lib/fiscal'
import { textoRespuesta, type Campo } from '../../lib/forms'

type Plantilla = { id: string; name: string; version: number; client_type: string | null; fields: Campo[] }
type Envio = { answers: Record<string, unknown>; status: string; submitted_at: string | null }
type Fila = {
  id: string; client_id: string; period_label: string; period_start: string | null; period_end: string | null
  status: EstadoPeriodo; due_date: string | null; template_id: string | null
  profiles: { company_name: string | null; rif: string | null } | null
  submissions: Envio | Envio[] | null
  form_templates: { name: string; fields: Campo[] } | null
}
type ClienteBase = { id: string; rif: string | null; company_name: string | null; client_type: string | null }

const uno = <T,>(x: T | T[] | null): T | null => (Array.isArray(x) ? (x[0] ?? null) : x)
const ESTADOS = Object.keys(ESTADOS_PERIODO) as EstadoPeriodo[]
const nuevoVacio = { label: '', start: '', end: '', due: '', usarCalendario: true, plantillaId: '' }

// Pestaña "Control fiscal": el semáforo de cada cliente y período.
export default function AdminFiscal() {
  const [filas, setFilas] = useState<Fila[]>([])
  const [plantillas, setPlantillas] = useState<Plantilla[]>([])
  const [calendario, setCalendario] = useState<Vencimiento[]>([])
  const [clientes, setClientes] = useState<ClienteBase[]>([])
  const [cargando, setCargando] = useState(true)
  const [periodoSel, setPeriodoSel] = useState('todos')
  const [estadoSel, setEstadoSel] = useState<'todos' | EstadoPeriodo>('todos')
  const [soloUrgentes, setSoloUrgentes] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [expandido, setExpandido] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null)
  const [np, setNp] = useState(nuevoVacio)
  const [creando, setCreando] = useState(false)

  const cargar = useCallback(async () => {
    const [f, t, c, cl] = await Promise.all([
      supabase.from('client_periods')
        .select('id,client_id,period_label,period_start,period_end,status,due_date,template_id,profiles(company_name,rif),submissions(answers,status,submitted_at),form_templates(name,fields)')
        .order('due_date', { ascending: true, nullsFirst: false }),
      supabase.from('form_templates').select('id,name,version,client_type,fields').eq('active', true).order('name'),
      supabase.from('due_dates').select('*'),
      supabase.from('profiles').select('id,rif,company_name,client_type').eq('role', 'client').eq('archived', false),
    ])
    setFilas((f.data as unknown as Fila[]) ?? [])
    setPlantillas((t.data as Plantilla[]) ?? [])
    setCalendario((c.data as Vencimiento[]) ?? [])
    setClientes((cl.data as ClienteBase[]) ?? [])
    setCargando(false)
  }, [])
  useEffect(() => { cargar() }, [cargar])

  // Etiquetas de período, de más reciente a más antiguo
  const periodos = useMemo(() => {
    const vistos = new Map<string, string>()
    for (const f of [...filas].sort((a, b) => (b.period_start ?? '').localeCompare(a.period_start ?? ''))) {
      if (!vistos.has(f.period_label)) vistos.set(f.period_label, f.period_start ?? '')
    }
    return Array.from(vistos.keys())
  }, [filas])

  const delPeriodo = useMemo(() => filas.filter((f) => periodoSel === 'todos' || f.period_label === periodoSel), [filas, periodoSel])

  const resumen = useMemo(() => {
    const r = { pending: 0, received: 0, processing: 0, ready: 0, vencidos: 0, porVencer: 0 }
    for (const f of delPeriodo) {
      r[f.status]++
      if (f.status !== 'ready') {
        const d = diasPara(f.due_date)
        if (d !== null && d < 0) r.vencidos++
        else if (d !== null && d <= 3) r.porVencer++
      }
    }
    return r
  }, [delPeriodo])

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return delPeriodo.filter((f) => {
      if (estadoSel !== 'todos' && f.status !== estadoSel) return false
      if (soloUrgentes && !estadoVencimiento(f.due_date, f.status === 'ready')?.urgente) return false
      return !q || `${f.profiles?.company_name} ${f.profiles?.rif}`.toLowerCase().includes(q)
    })
  }, [delPeriodo, estadoSel, soloUrgentes, busqueda])

  const cambiarEstado = async (id: string, status: EstadoPeriodo) => {
    const { error } = await supabase.from('client_periods').update({ status }).eq('id', id)
    setMensaje(error ? { tipo: 'error', texto: 'No se pudo cambiar el estado.' } : { tipo: 'exito', texto: 'Estado actualizado.' })
    cargar()
  }

  const cambiarVence = async (f: Fila, valor: string) => {
    if ((f.due_date ?? '') === valor) return
    const { error } = await supabase.from('client_periods').update({ due_date: valor || null }).eq('id', f.id)
    setMensaje(error ? { tipo: 'error', texto: 'No se pudo cambiar el vencimiento.' } : { tipo: 'exito', texto: 'Vencimiento actualizado.' })
    cargar()
  }

  const eliminar = async (f: Fila) => {
    if (!window.confirm(`¿Eliminar el período "${f.period_label}" de ${f.profiles?.company_name}? Se borran también los datos que envió.`)) return
    const { error } = await supabase.from('client_periods').delete().eq('id', f.id)
    setMensaje(error ? { tipo: 'error', texto: 'No se pudo eliminar.' } : { tipo: 'exito', texto: 'Período eliminado.' })
    cargar()
  }

  const crear = async (e: FormEvent) => {
    e.preventDefault()
    setMensaje(null)
    const etiqueta = np.label.trim()
    if (!etiqueta) return
    if (clientes.length === 0) return setMensaje({ tipo: 'error', texto: 'No hay clientes activos para crear el período.' })
    const defecto = plantillas.find((p) => p.id === np.plantillaId) ?? plantillas.find((p) => !p.client_type) ?? plantillas[0] ?? null
    const nuevas = clientes.map((c) => {
      const tipo = (c.client_type ?? '').trim().toLowerCase()
      const porTipo = tipo ? plantillas.find((p) => (p.client_type ?? '').trim().toLowerCase() === tipo) : undefined
      const delCalendario = np.usarCalendario ? vencimientoPara(calendario, etiqueta, c.rif) : null
      return {
        client_id: c.id, period_label: etiqueta, period_start: np.start || null, period_end: np.end || null,
        due_date: delCalendario ?? (np.due || null), template_id: (porTipo ?? defecto)?.id ?? null,
      }
    })
    setCreando(true)
    const { data, error } = await supabase.from('client_periods')
      .upsert(nuevas, { onConflict: 'client_id,period_label', ignoreDuplicates: true }).select('id')
    setCreando(false)
    if (error) return setMensaje({ tipo: 'error', texto: 'No se pudo crear el período.' })
    const creados = data?.length ?? 0
    setMensaje({ tipo: 'exito', texto: `Se crearon ${creados} período(s)${creados < nuevas.length ? `; ${nuevas.length - creados} cliente(s) ya lo tenían` : ''}.` })
    setNp(nuevoVacio); setPeriodoSel(etiqueta); cargar()
  }

  const exportarEstado = () => descargarCSV('control-fiscal.csv', [
    ['Cliente', 'RIF', 'Período', 'Estado', 'Vencimiento', 'Aviso de vencimiento', 'Datos enviados'],
    ...visibles.map((f) => [
      f.profiles?.company_name, f.profiles?.rif, f.period_label, ESTADOS_PERIODO[f.status].label, fechaCorta(f.due_date),
      estadoVencimiento(f.due_date, f.status === 'ready')?.texto ?? '', uno(f.submissions)?.status === 'submitted' ? 'Sí' : 'No',
    ]),
  ])

  const exportarDatos = () => {
    // Una columna por cada campo distinto que aparezca en las plantillas de las filas visibles.
    const columnas = new Map<string, string>()
    for (const f of visibles) for (const c of f.form_templates?.fields ?? []) if (!columnas.has(c.key)) columnas.set(c.key, c.label)
    const claves = Array.from(columnas.keys())
    descargarCSV('datos-recibidos.csv', [
      ['Cliente', 'RIF', 'Período', 'Estado', 'Enviado el', ...claves.map((k) => columnas.get(k))],
      ...visibles.filter((f) => uno(f.submissions)?.status === 'submitted').map((f) => {
        const s = uno(f.submissions)!
        const campos = f.form_templates?.fields ?? []
        return [
          f.profiles?.company_name, f.profiles?.rif, f.period_label, ESTADOS_PERIODO[f.status].label,
          s.submitted_at ? new Date(s.submitted_at).toLocaleString('es-VE') : '',
          ...claves.map((k) => textoRespuesta(campos.find((c) => c.key === k), s.answers[k])),
        ]
      }),
    ])
  }

  return (
    <>
      <div className="fila" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <h1 style={{ fontSize: '2.6rem' }}>Control fiscal</h1>
        <div className="fila">
          <button className="btn btn-sec" onClick={exportarEstado} disabled={visibles.length === 0}>Exportar estado (CSV)</button>
          <button className="btn btn-sec" onClick={exportarDatos} disabled={visibles.length === 0}>Exportar datos recibidos (CSV)</button>
        </div>
      </div>
      <p className="tarjeta aviso-legal" role="note">{CONFIG.avisoVencimientos}</p>

      <div className="fila" style={{ marginBottom: 16 }}>
        <div>
          <label htmlFor="f-periodo" className="sr">Período</label>
          <select id="f-periodo" value={periodoSel} onChange={(e) => setPeriodoSel(e.target.value)}>
            <option value="todos">Todos los períodos</option>
            {periodos.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
      </div>

      <div className="resumen">
        {ESTADOS.map((k) => (
          <button key={k} className="tarjeta" style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit' }}
            aria-pressed={estadoSel === k} onClick={() => setEstadoSel(estadoSel === k ? 'todos' : k)}>
            <span className="mu">{ESTADOS_PERIODO[k].label}</span><strong>{resumen[k]}</strong>
          </button>
        ))}
        <button className="tarjeta" style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit' }}
          aria-pressed={soloUrgentes} onClick={() => setSoloUrgentes(!soloUrgentes)}>
          <span className="mu">Vencidos o por vencer (3 días)</span><strong>{resumen.vencidos + resumen.porVencer}</strong>
        </button>
      </div>

      {mensaje && <p className={mensaje.tipo === 'error' ? 'error' : 'exito'} role="status">{mensaje.texto}</p>}

      <div className="fila" style={{ margin: '8px 0 16px' }}>
        <div style={{ flex: '1 1 260px' }}>
          <label htmlFor="f-buscar" className="sr">Buscar clientes</label>
          <input id="f-buscar" type="search" placeholder="Buscar por cliente o RIF" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </div>
        {(estadoSel !== 'todos' || soloUrgentes) && (
          <button className="btn btn-sec" onClick={() => { setEstadoSel('todos'); setSoloUrgentes(false) }}>Quitar filtros</button>
        )}
      </div>

      <div className="tarjeta" style={{ padding: '8px 16px', marginBottom: 32 }}>
        <div className="tabla-wrap">
          <table>
            <thead><tr><th>Cliente</th><th>Período</th><th>Estado</th><th>Cambiar estado</th><th>Vencimiento</th><th>Datos</th></tr></thead>
            <tbody>
              {cargando && <tr><td colSpan={6} className="mu">Cargando…</td></tr>}
              {!cargando && visibles.length === 0 && <tr><td colSpan={6} className="mu">No hay períodos que mostrar. Crea uno abajo.</td></tr>}
              {visibles.map((f) => {
                const envio = uno(f.submissions)
                const campos = f.form_templates?.fields ?? []
                return (
                  <Fragment key={f.id}>
                  <tr>
                    <td>{f.profiles?.company_name}<br /><span className="mu" style={{ fontSize: '.85rem' }}>{f.profiles?.rif}</span></td>
                    <td>{f.period_label}</td>
                    <td><EstadoChip estado={f.status} /></td>
                    <td>
                      <select aria-label={`Estado de ${f.profiles?.company_name} en ${f.period_label}`} value={f.status}
                        onChange={(e) => cambiarEstado(f.id, e.target.value as EstadoPeriodo)}>
                        {ESTADOS.map((k) => <option key={k} value={k}>{ESTADOS_PERIODO[k].label}</option>)}
                      </select>
                    </td>
                    <td>
                      <VencimientoChip fecha={f.due_date} estado={f.status} />
                      <input type="date" aria-label={`Vencimiento de ${f.profiles?.company_name}`} defaultValue={f.due_date ?? ''}
                        onBlur={(e) => cambiarVence(f, e.target.value)} style={{ marginTop: 6, minWidth: 150 }} />
                    </td>
                    <td>
                      <div className="fila">
                        <button className="btn btn-sec btn-chico" disabled={!envio} onClick={() => setExpandido(expandido === f.id ? null : f.id)}>
                          {envio ? (expandido === f.id ? 'Ocultar' : envio.status === 'draft' ? 'Ver borrador' : 'Ver datos') : 'Sin datos'}
                        </button>
                        <button className="btn btn-sec btn-chico" onClick={() => eliminar(f)}>Eliminar</button>
                      </div>
                    </td>
                  </tr>
                  {expandido === f.id && envio && (
                    <tr>
                      <td colSpan={6}>
                        <p className="mu">
                          {envio.status === 'draft' ? 'Borrador (el cliente aún no lo envió)' : `Enviado el ${envio.submitted_at ? new Date(envio.submitted_at).toLocaleString('es-VE') : ''}`}
                          {f.form_templates ? ` · Formulario: ${f.form_templates.name}` : ''}
                        </p>
                        <dl className="dl">
                          {campos.map((c) => (<div key={c.key} style={{ display: 'contents' }}><dt>{c.label}</dt><dd>{textoRespuesta(c, envio.answers[c.key])}</dd></div>))}
                          {Object.keys(envio.answers).filter((k) => !campos.some((c) => c.key === k)).map((k) => (
                            <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{textoRespuesta(undefined, envio.answers[k])}</dd></div>
                          ))}
                        </dl>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <form className="tarjeta" onSubmit={crear}>
        <h2 style={{ fontSize: '1.9rem' }}>Abrir un período para los clientes</h2>
        <p className="mu" style={{ marginTop: 4 }}>
          Se crea una fila para cada cliente no archivado. Usa el formulario que corresponde a su tipo de cliente, o el que elijas abajo.
        </p>
        <div className="grid2">
          <div className="campo"><label htmlFor="np-label">Nombre del período (ej. 1ª quincena nov. 2026)</label>
            <input id="np-label" required value={np.label} onChange={(e) => setNp({ ...np, label: e.target.value })} /></div>
          <div className="campo"><label htmlFor="np-start">Desde</label>
            <input id="np-start" type="date" value={np.start} onChange={(e) => setNp({ ...np, start: e.target.value })} /></div>
          <div className="campo"><label htmlFor="np-end">Hasta</label>
            <input id="np-end" type="date" value={np.end} onChange={(e) => setNp({ ...np, end: e.target.value })} /></div>
          <div className="campo"><label htmlFor="np-due">Vencimiento general (opcional)</label>
            <input id="np-due" type="date" value={np.due} onChange={(e) => setNp({ ...np, due: e.target.value })} /></div>
          <div className="campo"><label htmlFor="np-tpl">Formulario por defecto</label>
            <select id="np-tpl" value={np.plantillaId} onChange={(e) => setNp({ ...np, plantillaId: e.target.value })}>
              <option value="">Automático (el general)</option>
              {plantillas.map((p) => <option key={p.id} value={p.id}>{p.name} (v{p.version}){p.client_type ? ` · ${p.client_type}` : ''}</option>)}
            </select></div>
        </div>
        <label className="campo-check">
          <input type="checkbox" checked={np.usarCalendario} onChange={(e) => setNp({ ...np, usarCalendario: e.target.checked })} />
          <span>Tomar el vencimiento del calendario según el último dígito del RIF de cada cliente</span>
        </label>
        <button className="btn" style={{ marginTop: 20 }} disabled={creando}>{creando ? 'Creando…' : 'Crear período'}</button>
      </form>
    </>
  )
}
