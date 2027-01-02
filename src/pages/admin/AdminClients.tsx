import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { crearCliente, gestionarCliente } from '../../lib/clients'
import { descargarCSV } from '../../lib/csv'
import StatusChip from '../../components/StatusChip'
import ConfirmDialog from '../../components/ConfirmDialog'
import { ESTATUS, type Estatus } from '../../config'

export type Cliente = {
  id: string; company_name: string | null; email: string | null; rif: string | null
  contact_name: string | null; whatsapp: string | null; status: Estatus; archived: boolean
}
type Accion = { tipo: 'archivar' | 'restaurar' | 'eliminar'; cliente: Cliente } | null
type Props = {
  modo?: 'lista' | 'crear'
  onVerArchivos?: (clientId: string) => void
  onIrNuevoCliente?: () => void
  onClienteCreado?: () => void
}

const vacio = { company_name: '', email: '', rif: '', contact_name: '', whatsapp: '', status: 'active' as Estatus }

export default function AdminClients({
  modo = 'lista',
  onVerArchivos,
  onIrNuevoCliente,
  onClienteCreado,
}: Props) {
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [notas, setNotas] = useState<Record<string, string>>({})
  const [busqueda, setBusqueda] = useState('')
  const [verArchivados, setVerArchivados] = useState(false)
  const [form, setForm] = useState(vacio)
  const [mensaje, setMensaje] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [accion, setAccion] = useState<Accion>(null)

  const cargar = useCallback(async () => {
    const [c, n] = await Promise.all([
      supabase.from('profiles').select('id,company_name,email,rif,contact_name,whatsapp,status,archived')
        .eq('role', 'client').order('company_name'),
      supabase.from('client_notes').select('client_id,note'),
    ])
    setClientes((c.data as Cliente[]) ?? [])
    setNotas(Object.fromEntries(((n.data as { client_id: string; note: string }[]) ?? []).map((x) => [x.client_id, x.note])))
  }, [])

  useEffect(() => {
    if (modo === 'lista') void cargar()
  }, [cargar, modo])

  const resumen = useMemo(() => {
    const vivos = clientes.filter((c) => !c.archived)
    return {
      active: vivos.filter((c) => c.status === 'active').length,
      payment_notice: vivos.filter((c) => c.status === 'payment_notice').length,
      suspended: vivos.filter((c) => c.status === 'suspended').length,
      archivados: clientes.length - vivos.length,
    }
  }, [clientes])

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return clientes.filter((c) => c.archived === verArchivados &&
      (!q || `${c.company_name} ${c.email} ${c.rif}`.toLowerCase().includes(q)))
  }, [clientes, busqueda, verArchivados])

  const cambiarEstatus = async (id: string, status: Estatus) => {
    const { error } = await supabase.from('profiles').update({ status }).eq('id', id)
    setMensaje(error ? { tipo: 'error', texto: 'No se pudo cambiar el estatus.' } : { tipo: 'exito', texto: 'Estatus actualizado.' })
    void cargar()
  }

  const guardarNota = async (id: string, texto: string) => {
    if (texto === (notas[id] ?? '')) return
    const { error } = await supabase.from('client_notes').upsert({ client_id: id, note: texto, updated_at: new Date().toISOString() })
    if (error) return setMensaje({ tipo: 'error', texto: 'No se pudo guardar la nota.' })
    setNotas({ ...notas, [id]: texto })
  }

  const enviarEnlace = async (c: Cliente) => {
    if (!c.email) return
    const { error } = await supabase.auth.resetPasswordForEmail(c.email, { redirectTo: `${window.location.origin}/nueva-contrasena` })
    setMensaje(error
      ? { tipo: 'error', texto: 'No se pudo enviar el enlace. Espera un minuto e intenta de nuevo.' }
      : { tipo: 'exito', texto: `Enlace de acceso enviado a ${c.email}.` })
  }

  const crear = async (e: FormEvent) => {
    e.preventDefault()
    setMensaje(null); setEnviando(true)
    const error = await crearCliente(form)
    setEnviando(false)
    if (error) return setMensaje({ tipo: 'error', texto: error })
    setMensaje({ tipo: 'exito', texto: 'Cliente creado. Le enviamos una invitación por correo.' })
    setForm(vacio)
    if (modo === 'lista') void cargar()
    onClienteCreado?.()
  }

  const confirmar = async () => {
    if (!accion) return
    const { tipo, cliente } = accion
    setAccion(null)
    const error = await gestionarCliente(tipo === 'archivar' ? 'archive' : tipo === 'restaurar' ? 'unarchive' : 'delete', cliente.id)
    const hecho = tipo === 'archivar' ? 'archivado' : tipo === 'restaurar' ? 'restaurado' : 'eliminado'
    setMensaje(error ? { tipo: 'error', texto: error } : { tipo: 'exito', texto: `Cliente ${hecho}.` })
    void cargar()
  }

  const exportar = () => descargarCSV('clientes.csv', [
    ['Cliente', 'RIF', 'Contacto', 'Correo', 'WhatsApp', 'Estatus', 'Archivado'],
    ...clientes.map((c) => [c.company_name, c.rif, c.contact_name, c.email, c.whatsapp, ESTATUS[c.status].label, c.archived ? 'Sí' : 'No']),
  ])

  const campo = (k: keyof typeof vacio, etiqueta: string, tipo = 'text', requerido = false) => (
    <div className="campo">
      <label htmlFor={`c-${k}`}>{etiqueta}</label>
      <input id={`c-${k}`} type={tipo} required={requerido} value={form[k]}
        onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </div>
  )

  const textos = accion && {
    archivar: { titulo: 'Archivar cliente', texto: `Se bloqueará el acceso de ${accion.cliente.company_name} y se ocultará de la lista, pero se conservan sus documentos e historial. Podrás restaurarlo cuando quieras.`, boton: 'Archivar' },
    restaurar: { titulo: 'Restaurar cliente', texto: `Se reactivará el acceso de ${accion.cliente.company_name}.`, boton: 'Restaurar' },
    eliminar: { titulo: 'Eliminar cliente definitivamente', texto: 'Se borrarán su usuario, sus documentos y archivos y su historial de descargas. No se puede deshacer. Si solo dejó de contratar, es mejor archivarlo.', boton: 'Eliminar definitivamente' },
  }[accion.tipo]

  if (modo === 'crear') {
    return (
      <>
        <h1 style={{ fontSize: '2.6rem', marginBottom: 12 }}>Nuevo cliente</h1>
        {mensaje && <p className={mensaje.tipo === 'error' ? 'error' : 'exito'} role="status">{mensaje.texto}</p>}
        <form className="tarjeta tarjeta-accion" onSubmit={(e) => void crear(e)}>
          <h2 style={{ fontSize: '1.8rem' }}>Datos de registro</h2>
          <p className="mu" style={{ marginTop: 4 }}>El cliente recibe un correo para crear su propia contraseña.</p>
          <div className="grid2">
            {campo('company_name', 'Nombre o razón social', 'text', true)}
            {campo('email', 'Correo de acceso', 'email', true)}
            {campo('rif', 'RIF')}
            {campo('contact_name', 'Persona de contacto')}
            {campo('whatsapp', 'WhatsApp o teléfono')}
            <div className="campo">
              <label htmlFor="c-status">Estatus inicial</label>
              <select id="c-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Estatus })}>
                {(Object.keys(ESTATUS) as Estatus[]).map((k) => <option key={k} value={k}>{ESTATUS[k].label}</option>)}
              </select>
            </div>
          </div>
          <button className="btn" style={{ marginTop: 24 }} disabled={enviando}>{enviando ? 'Creando…' : 'Crear cliente'}</button>
        </form>
      </>
    )
  }

  return (
    <>
      <div className="fila" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
        <h1 style={{ fontSize: '2.6rem' }}>Clientes</h1>
        <div className="fila">
          {onIrNuevoCliente && (
            <button type="button" className="btn" onClick={onIrNuevoCliente}>Nuevo cliente</button>
          )}
          <button type="button" className="btn btn-sec" onClick={exportar} disabled={clientes.length === 0}>Exportar a Excel (CSV)</button>
        </div>
      </div>

      <div className="resumen">
        <div className="tarjeta"><span className="mu">Activos</span><strong>{resumen.active}</strong></div>
        <div className="tarjeta"><span className="mu">Con aviso de pago</span><strong>{resumen.payment_notice}</strong></div>
        <div className="tarjeta"><span className="mu">Suspendidos</span><strong>{resumen.suspended}</strong></div>
      </div>

      {mensaje && <p className={mensaje.tipo === 'error' ? 'error' : 'exito'} role="status">{mensaje.texto}</p>}

      <div className="fila" style={{ margin: '16px 0' }}>
        <div style={{ flex: '1 1 260px' }}>
          <label htmlFor="buscar-c" className="sr">Buscar clientes</label>
          <input id="buscar-c" type="search" placeholder="Buscar por nombre, correo o RIF" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </div>
        <button type="button" className="btn btn-sec" aria-pressed={verArchivados} onClick={() => setVerArchivados(!verArchivados)}>
          {verArchivados ? 'Ver clientes activos' : `Ver archivados (${resumen.archivados})`}
        </button>
      </div>

      <div className="tarjeta" style={{ padding: '8px 16px', marginBottom: 24 }}>
        <div className="tabla-wrap">
          <table>
            <thead><tr><th>Cliente</th><th>Correo</th><th>Estatus</th><th>Cambiar estatus</th><th>Notas internas</th><th>Acciones</th></tr></thead>
            <tbody>
              {filtrados.length === 0 && (
                <tr><td colSpan={6} className="mu">{clientes.length === 0 ? 'Aún no hay clientes. Usa la pestaña Nuevo cliente o importa un Excel.' : 'No hay clientes que coincidan.'}</td></tr>
              )}
              {filtrados.map((c) => (
                <tr key={c.id}>
                  <td>{c.company_name}<br /><span className="mu" style={{ fontSize: '.85rem' }}>{c.rif}</span></td>
                  <td className="mu">{c.email}</td>
                  <td><StatusChip status={c.status} /></td>
                  <td>
                    <select aria-label={`Estatus de ${c.company_name}`} value={c.status} disabled={c.archived}
                      onChange={(e) => void cambiarEstatus(c.id, e.target.value as Estatus)}>
                      {(Object.keys(ESTATUS) as Estatus[]).map((k) => <option key={k} value={k}>{ESTATUS[k].label}</option>)}
                    </select>
                  </td>
                  <td>
                    <input aria-label={`Notas de ${c.company_name}`} defaultValue={notas[c.id] ?? ''} placeholder="Solo visible para la oficina"
                      onBlur={(e) => void guardarNota(c.id, e.target.value)} style={{ minWidth: 200 }} />
                  </td>
                  <td>
                    <div className="fila">
                      {onVerArchivos && (
                        <button type="button" className="btn btn-sec btn-chico" onClick={() => onVerArchivos(c.id)}>Ver archivos</button>
                      )}
                      {!c.archived && <button type="button" className="btn btn-sec btn-chico" onClick={() => void enviarEnlace(c)}>Enviar acceso</button>}
                      {c.archived
                        ? <button type="button" className="btn btn-sec btn-chico" onClick={() => setAccion({ tipo: 'restaurar', cliente: c })}>Restaurar</button>
                        : <button type="button" className="btn btn-sec btn-chico" onClick={() => setAccion({ tipo: 'archivar', cliente: c })}>Archivar</button>}
                      <button type="button" className="btn btn-sec btn-chico" onClick={() => setAccion({ tipo: 'eliminar', cliente: c })}>Eliminar</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        abierto={!!accion} titulo={textos?.titulo ?? ''} texto={textos?.texto ?? ''} botonTexto={textos?.boton ?? ''}
        peligro={accion?.tipo === 'eliminar'}
        palabraConfirmar={accion?.tipo === 'eliminar' ? accion.cliente.company_name ?? undefined : undefined}
        onConfirmar={() => void confirmar()} onCancelar={() => setAccion(null)}
      />
    </>
  )
}
```[cite: 14]

Cuando te confirmen el tipo de correo/cuenta de la oficina (Google Workspace vs. Gmail personal), retomamos la sincronización con Drive.
