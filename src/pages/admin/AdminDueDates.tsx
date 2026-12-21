import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { CONFIG } from '../../config'
import { estadoVencimiento, fechaCorta, type Vencimiento } from '../../lib/fiscal'

const vacio = { obligation: '', taxpayer_type: '', rif_last_digit: '', period_label: '', due_date: '', notes: '' }

// Pestaña "Vencimientos": calendario que mantiene la oficina (no se calcula solo).
export default function AdminDueDates() {
  const [lista, setLista] = useState<Vencimiento[]>([])
  const [form, setForm] = useState(vacio)
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null)
  const [guardando, setGuardando] = useState(false)

  const cargar = useCallback(async () => {
    const { data } = await supabase.from('due_dates').select('*').order('due_date', { ascending: true })
    setLista((data as Vencimiento[]) ?? [])
  }, [])
  useEffect(() => { cargar() }, [cargar])

  const proximos = useMemo(() => lista.filter((v) => {
    const e = estadoVencimiento(v.due_date, false)
    return e && (e.urgente || e.clase === '')
  }).length, [lista])

  const agregar = async (e: FormEvent) => {
    e.preventDefault()
    setMensaje(null); setGuardando(true)
    const { error } = await supabase.from('due_dates').insert({
      obligation: form.obligation.trim(), taxpayer_type: form.taxpayer_type.trim() || null,
      rif_last_digit: form.rif_last_digit === '' ? null : Number(form.rif_last_digit),
      period_label: form.period_label.trim() || null, due_date: form.due_date, notes: form.notes.trim() || null,
    })
    setGuardando(false)
    if (error) return setMensaje({ tipo: 'error', texto: 'No se pudo guardar el vencimiento.' })
    setMensaje({ tipo: 'exito', texto: 'Vencimiento agregado.' }); setForm(vacio); cargar()
  }

  const eliminar = async (v: Vencimiento) => {
    if (!window.confirm(`¿Eliminar "${v.obligation}" del ${fechaCorta(v.due_date)}?`)) return
    const { error } = await supabase.from('due_dates').delete().eq('id', v.id)
    setMensaje(error ? { tipo: 'error', texto: 'No se pudo eliminar.' } : { tipo: 'exito', texto: 'Vencimiento eliminado.' })
    cargar()
  }

  return (
    <>
      <h1 style={{ fontSize: '2.6rem', marginBottom: 8 }}>Calendario de vencimientos</h1>
      <p className="tarjeta aviso-legal" role="note">{CONFIG.avisoVencimientos}</p>
      <p className="mu">
        Escribe aquí las fechas que publica el SENIAT u otros entes. El nombre del período debe coincidir con el que uses en "Control fiscal"
        para que se asigne solo. Vencimientos registrados: <strong>{lista.length}</strong> (por vencer o futuros: {proximos}).
      </p>
      {mensaje && <p className={mensaje.tipo === 'error' ? 'error' : 'exito'} role="status">{mensaje.texto}</p>}

      <div className="tarjeta" style={{ padding: '8px 16px', margin: '16px 0 32px' }}>
        <div className="tabla-wrap">
          <table>
            <thead><tr><th>Fecha</th><th>Obligación</th><th>Dígito del RIF</th><th>Tipo de contribuyente</th><th>Período</th><th>Notas</th><th /></tr></thead>
            <tbody>
              {lista.length === 0 && <tr><td colSpan={7} className="mu">Aún no hay vencimientos. Agrega el primero abajo.</td></tr>}
              {lista.map((v) => {
                const e = estadoVencimiento(v.due_date, false)
                return (
                  <tr key={v.id}>
                    <td>{fechaCorta(v.due_date)}<br />{e && <span className={`chip ${e.clase}`} style={e.clase ? undefined : { background: 'transparent', padding: 0 }}>{e.texto}</span>}</td>
                    <td>{v.obligation}</td>
                    <td className="mu">{v.rif_last_digit ?? 'Todos'}</td>
                    <td className="mu">{v.taxpayer_type ?? '—'}</td>
                    <td className="mu">{v.period_label ?? '—'}</td>
                    <td className="mu">{v.notes ?? ''}</td>
                    <td><button className="btn btn-sec btn-chico" onClick={() => eliminar(v)}>Eliminar</button></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <form className="tarjeta" onSubmit={agregar}>
        <h2 style={{ fontSize: '1.9rem' }}>Nuevo vencimiento</h2>
        <div className="grid2">
          <div className="campo"><label htmlFor="v-ob">Obligación (ej. Declaración de IVA)</label>
            <input id="v-ob" required value={form.obligation} onChange={(e) => setForm({ ...form, obligation: e.target.value })} /></div>
          <div className="campo"><label htmlFor="v-fecha">Fecha de vencimiento</label>
            <input id="v-fecha" type="date" required value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></div>
          <div className="campo"><label htmlFor="v-dig">Último dígito del RIF</label>
            <select id="v-dig" value={form.rif_last_digit} onChange={(e) => setForm({ ...form, rif_last_digit: e.target.value })}>
              <option value="">Todos</option>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => <option key={d} value={d}>{d}</option>)}
            </select></div>
          <div className="campo"><label htmlFor="v-tipo">Tipo de contribuyente (opcional)</label>
            <input id="v-tipo" value={form.taxpayer_type} onChange={(e) => setForm({ ...form, taxpayer_type: e.target.value })} /></div>
          <div className="campo"><label htmlFor="v-per">Período al que aplica</label>
            <input id="v-per" value={form.period_label} onChange={(e) => setForm({ ...form, period_label: e.target.value })} /></div>
          <div className="campo"><label htmlFor="v-not">Notas (opcional)</label>
            <input id="v-not" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
        </div>
        <button className="btn" style={{ marginTop: 20 }} disabled={guardando}>{guardando ? 'Guardando…' : 'Agregar vencimiento'}</button>
      </form>
    </>
  )
}
