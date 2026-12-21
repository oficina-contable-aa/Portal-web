import { useCallback, useEffect, useState } from 'react'
import { EstadoChip, VencimientoChip } from '../../components/PeriodoChip'
import DynamicForm from '../../components/DynamicForm'
import { CONFIG, type EstadoPeriodo } from '../../config'
import { fechaCorta } from '../../lib/fiscal'
import { aValoresDeFormulario, type Campo, type Respuestas } from '../../lib/forms'
import { mensajeDeFuncion, supabase } from '../../lib/supabase'

type Plantilla = { id: string; name: string; fields: Campo[] }
type Periodo = {
  id: string; period_label: string; period_start: string | null; period_end: string | null
  status: EstadoPeriodo; due_date: string | null; template_id: string | null
  form_templates: Plantilla | Plantilla[] | null
}
type Envio = { client_period_id: string; answers: Record<string, unknown>; status: 'draft' | 'submitted'; submitted_at: string | null }

const unaPlantilla = (p: Periodo): Plantilla | null =>
  Array.isArray(p.form_templates) ? (p.form_templates[0] ?? null) : p.form_templates

// Pestaña "Reportar datos": el cliente llena el formulario de cada período y lo envía a la oficina.
export default function ClientData() {
  const [periodos, setPeriodos] = useState<Periodo[]>([])
  const [envios, setEnvios] = useState<Record<string, Envio>>({})
  const [cargando, setCargando] = useState(true)
  const [abierto, setAbierto] = useState<string | null>(null)
  const [valores, setValores] = useState<Respuestas>({})
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const cargar = useCallback(async () => {
    const { data: p } = await supabase.from('client_periods')
      .select('id,period_label,period_start,period_end,status,due_date,template_id,form_templates(id,name,fields)')
      .order('period_start', { ascending: false, nullsFirst: false })
    const lista = (p as unknown as Periodo[]) ?? []
    setPeriodos(lista)
    if (lista.length > 0) {
      const { data: e } = await supabase.from('submissions')
        .select('client_period_id,answers,status,submitted_at').in('client_period_id', lista.map((x) => x.id))
      setEnvios(Object.fromEntries(((e as Envio[]) ?? []).map((x) => [x.client_period_id, x])))
    }
    setCargando(false)
  }, [])
  useEffect(() => { cargar() }, [cargar])

  const abrir = (p: Periodo) => {
    if (abierto === p.id) return setAbierto(null)
    setMensaje(null)
    setValores(aValoresDeFormulario(envios[p.id]?.answers))
    setAbierto(p.id)
  }

  const guardar = async (p: Periodo, enviar: boolean) => {
    setMensaje(null); setOcupado(true)
    const { error } = await supabase.functions.invoke('submit-period-data', {
      body: { periodId: p.id, answers: valores, enviar },
    })
    setOcupado(false)
    if (error) return setMensaje({ tipo: 'error', texto: await mensajeDeFuncion(error, 'No se pudo guardar. Intenta de nuevo.') })
    setMensaje({ tipo: 'exito', texto: enviar ? 'Datos enviados a la oficina. Gracias.' : 'Borrador guardado.' })
    if (enviar) setAbierto(null)
    cargar()
  }

  const pendientes = periodos.filter((p) => p.status === 'pending').length

  return (
    <>
      <h1 style={{ fontSize: '2.8rem', margin: '8px 0 8px' }}>Reportar datos</h1>
      <p className="mu" style={{ marginBottom: 16 }}>
        Llena los datos de cada período y envíalos a la oficina. Puedes guardar un borrador y volver después.
      </p>
      <p className="tarjeta aviso-legal" role="note">{CONFIG.avisoVencimientos}</p>
      {!cargando && <p className="mu" style={{ marginBottom: 12 }}>Períodos pendientes de entrega: <strong>{pendientes}</strong></p>}
      {mensaje && <p className={mensaje.tipo === 'error' ? 'error' : 'exito'} role="status">{mensaje.texto}</p>}

      <div className="periodos">
        {cargando && <p className="mu">Cargando…</p>}
        {!cargando && periodos.length === 0 && (
          <div className="tarjeta"><p className="mu">La oficina aún no abrió ningún período para ti. Cuando lo haga, aparecerá aquí.</p></div>
        )}
        {periodos.map((p) => {
          const plantilla = unaPlantilla(p)
          const envio = envios[p.id]
          const editable = p.status === 'pending' || p.status === 'received'
          return (
            <article className="tarjeta periodo" key={p.id}>
              <div className="periodo-cab">
                <div>
                  <h3>{p.period_label}</h3>
                  <p className="mu">
                    {p.period_start || p.period_end ? `${fechaCorta(p.period_start)} al ${fechaCorta(p.period_end)}` : 'Sin fechas definidas'}
                  </p>
                </div>
                <div className="fila">
                  <EstadoChip estado={p.status} />
                  <VencimientoChip fecha={p.due_date} estado={p.status} />
                </div>
              </div>
              {envio?.status === 'submitted' && envio.submitted_at && (
                <p className="mu" style={{ marginTop: 8 }}>
                  Enviado el {new Date(envio.submitted_at).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })}
                </p>
              )}
              {envio?.status === 'draft' && <p className="mu" style={{ marginTop: 8 }}>Tienes un borrador guardado.</p>}
              <div style={{ marginTop: 14 }}>
                <button className={abierto === p.id ? 'btn btn-sec btn-chico' : 'btn btn-chico'} onClick={() => abrir(p)}>
                  {abierto === p.id ? 'Cerrar' : editable ? (envio ? 'Revisar o editar' : 'Reportar datos') : 'Ver lo enviado'}
                </button>
              </div>

              {abierto === p.id && (
                <div style={{ marginTop: 16 }}>
                  {!plantilla ? (
                    <p className="mu">La oficina aún no definió el formulario de este período.</p>
                  ) : (
                    <>
                      {!editable && <p className="mu">Este período ya está en proceso. Para cambios, comunícate con la oficina.</p>}
                      <DynamicForm idBase={`p-${p.id}`} campos={plantilla.fields} valores={valores}
                        deshabilitado={!editable} onCambio={(k, v) => setValores({ ...valores, [k]: v })} />
                      {editable && (
                        <div className="fila" style={{ marginTop: 20 }}>
                          <button className="btn btn-sec" disabled={ocupado} onClick={() => guardar(p, false)}>Guardar borrador</button>
                          <button className="btn" disabled={ocupado} onClick={() => guardar(p, true)}>
                            {ocupado ? 'Enviando…' : envio?.status === 'submitted' ? 'Enviar de nuevo' : 'Enviar a la oficina'}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </article>
          )
        })}
      </div>
    </>
  )
}
