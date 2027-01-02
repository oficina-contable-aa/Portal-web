import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'

type PerfilCliente = {
  company_name: string | null
  rif: string | null
  email: string | null
}

type SubidaCliente = {
  id: string
  client_id: string
  title: string
  category: string
  period_label: string | null
  notes: string | null
  file_name: string
  file_path: string
  reviewed: boolean
  created_at: string
  profiles: PerfilCliente | PerfilCliente[] | null
}

type FiltroRevision = 'pendientes' | 'revisados' | 'todos'

const fecha = (iso: string) =>
  new Date(iso).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })

const claveMes = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'sin-fecha'
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const etiquetaMes = (ym: string) => {
  if (ym === 'sin-fecha') return 'Sin fecha'
  const [y, m] = ym.split('-')
  const d = new Date(Number(y), Number(m) - 1, 1)
  if (Number.isNaN(d.getTime())) return ym
  const texto = d.toLocaleDateString('es-VE', { month: 'long', year: 'numeric' })
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

const extraerPerfil = (p: SubidaCliente['profiles']): PerfilCliente | null => {
  if (!p) return null
  return Array.isArray(p) ? (p[0] ?? null) : p
}

export default function AdminUploadsInbox() {
  const [items, setItems] = useState<SubidaCliente[]>([])
  const [cargando, setCargando] = useState(true)
  const [filtro, setFiltro] = useState<FiltroRevision>('pendientes')
  const [clienteFiltro, setClienteFiltro] = useState<string>('todos')
  const [mesFiltro, setMesFiltro] = useState<string>('todos')
  const [clientesAbiertos, setClientesAbiertos] = useState<Record<string, boolean>>({})
  const [mesesAbiertos, setMesesAbiertos] = useState<Record<string, boolean>>({})
  const [busqueda, setBusqueda] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [ocupadoId, setOcupadoId] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    setMensaje('')

    const { data, error } = await supabase
      .from('client_uploads')
      .select(
        'id,client_id,title,category,period_label,notes,file_name,file_path,reviewed,created_at,profiles(company_name,rif,email)',
      )
      .order('created_at', { ascending: false })

    if (error) {
      setMensaje(`No se pudo cargar la bandeja: ${error.message}`)
      setItems([])
    } else {
      const rows = (data as unknown as SubidaCliente[]) ?? []
      setItems(rows)
      const primerCliente = rows[0]?.client_id
      const primerMes = rows[0] ? `${rows[0].client_id}::${claveMes(rows[0].created_at)}` : null
      if (primerCliente) {
        setClientesAbiertos((prev) => (Object.keys(prev).length === 0 ? { [primerCliente]: true } : prev))
      }
      if (primerMes) {
        setMesesAbiertos((prev) => (Object.keys(prev).length === 0 ? { [primerMes]: true } : prev))
      }
    }
    setCargando(false)
  }, [])

  useEffect(() => {
    void cargar()
  }, [cargar])

  const pendientesCount = useMemo(() => items.filter((i) => !i.reviewed).length, [items])

  const opcionesClientes = useMemo(() => {
    const mapa = new Map<string, string>()
    for (const item of items) {
      const perfil = extraerPerfil(item.profiles)
      const nombre = perfil?.company_name ?? item.client_id
      mapa.set(item.client_id, nombre)
    }
    return Array.from(mapa.entries()).sort((a, b) => a[1].localeCompare(b[1], 'es'))
  }, [items])

  const mesesDisponibles = useMemo(() => {
    const set = new Set(items.map((i) => claveMes(i.created_at)))
    return Array.from(set).sort().reverse()
  }, [items])

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return items.filter((item) => {
      if (filtro === 'pendientes' && item.reviewed) return false
      if (filtro === 'revisados' && !item.reviewed) return false
      if (clienteFiltro !== 'todos' && item.client_id !== clienteFiltro) return false
      if (mesFiltro !== 'todos' && claveMes(item.created_at) !== mesFiltro) return false
      if (!q) return true

      const perfil = extraerPerfil(item.profiles)
      const texto = [
        item.title,
        item.file_name,
        item.category,
        item.period_label ?? '',
        item.notes ?? '',
        perfil?.company_name ?? '',
        perfil?.rif ?? '',
      ]
        .join(' ')
        .toLowerCase()
      return texto.includes(q)
    })
  }, [items, filtro, clienteFiltro, mesFiltro, busqueda])

  // Árbol: Cliente -> Mes -> Subidas
  const arbolClientes = useMemo(() => {
    const porCliente = new Map<
      string,
      { nombre: string; rif: string | null; meses: Map<string, SubidaCliente[]> }
    >()

    for (const item of visibles) {
      const perfil = extraerPerfil(item.profiles)
      const nombre = perfil?.company_name ?? 'Cliente'
      const rif = perfil?.rif ?? null
      const ym = claveMes(item.created_at)

      let entrada = porCliente.get(item.client_id)
      if (!entrada) {
        entrada = { nombre, rif, meses: new Map() }
        porCliente.set(item.client_id, entrada)
      }
      const listaMes = entrada.meses.get(ym) ?? []
      listaMes.push(item)
      entrada.meses.set(ym, listaMes)
    }

    return Array.from(porCliente.entries())
      .map(([clientId, data]) => ({
        clientId,
        nombre: data.nombre,
        rif: data.rif,
        meses: Array.from(data.meses.entries()).sort(([a], [b]) => b.localeCompare(a)),
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  }, [visibles])

  const abrirArchivo = async (item: SubidaCliente) => {
    setMensaje('')
    setOcupadoId(item.id)

    const { data, error } = await supabase.storage
      .from('client-uploads')
      .createSignedUrl(item.file_path, 60)

    setOcupadoId(null)

    if (error || !data?.signedUrl) {
      return setMensaje(`No se pudo generar el enlace de descarga: ${error?.message ?? 'error desconocido'}`)
    }

    window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  const alternarRevisado = async (item: SubidaCliente) => {
    setMensaje('')
    setOcupadoId(item.id)

    const siguienteEstado = !item.reviewed
    const { error } = await supabase
      .from('client_uploads')
      .update({ reviewed: siguienteEstado })
      .eq('id', item.id)

    setOcupadoId(null)

    if (error) {
      return setMensaje(`No se pudo actualizar el estado: ${error.message}`)
    }

    setItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, reviewed: siguienteEstado } : row)),
    )
  }

  const alternarCliente = (clientId: string) => {
    setClientesAbiertos((prev) => ({ ...prev, [clientId]: !(prev[clientId] ?? true) }))
  }

  const alternarMes = (clave: string) => {
    setMesesAbiertos((prev) => ({ ...prev, [clave]: !(prev[clave] ?? true) }))
  }

  return (
    <section style={{ marginTop: 16 }}>
      <div className="fila" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: '2rem', margin: 0 }}>Bandeja de archivos de clientes</h2>
          <p className="mu" style={{ marginTop: 4 }}>
            Carpetas por cliente y mes ({pendientesCount} pendiente{pendientesCount === 1 ? '' : 's'} de revisión).
          </p>
        </div>
        <button type="button" className="btn btn-sec btn-chico" onClick={() => void cargar()} disabled={cargando}>
          {cargando ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>

      <div className="fila" style={{ margin: '14px 0', flexWrap: 'wrap', gap: 10 }}>
        <input
          type="search"
          placeholder="Buscar por empresa, RIF, archivo o período"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          style={{ flex: '1 1 220px' }}
        />
        <select
          aria-label="Filtrar por cliente"
          value={clienteFiltro}
          onChange={(e) => setClienteFiltro(e.target.value)}
          style={{ width: 'auto', minWidth: 180 }}
        >
          <option value="todos">Todos los clientes</option>
          {opcionesClientes.map(([id, nombre]) => (
            <option key={id} value={id}>{nombre}</option>
          ))}
        </select>
        <select
          aria-label="Filtrar por mes"
          value={mesFiltro}
          onChange={(e) => setMesFiltro(e.target.value)}
          style={{ width: 'auto', minWidth: 170 }}
        >
          <option value="todos">Todos los meses</option>
          {mesesDisponibles.map((ym) => (
            <option key={ym} value={ym}>{etiquetaMes(ym)}</option>
          ))}
        </select>
        <div className="fila" role="group" aria-label="Filtrar subidas">
          {(
            [
              ['pendientes', `Pendientes (${pendientesCount})`],
              ['revisados', 'Revisados'],
              ['todos', 'Todos'],
            ] as const
          ).map(([clave, etiqueta]) => (
            <button
              key={clave}
              type="button"
              className={filtro === clave ? 'btn btn-chico' : 'btn btn-sec btn-chico'}
              aria-pressed={filtro === clave}
              onClick={() => setFiltro(clave)}
            >
              {etiqueta}
            </button>
          ))}
        </div>
      </div>

      {mensaje && (
        <p className="error" role="alert">
          {mensaje}
        </p>
      )}

      {cargando && (
        <div className="tarjeta"><p className="mu">Cargando bandeja…</p></div>
      )}

      {!cargando && arbolClientes.length === 0 && (
        <div className="tarjeta"><p className="mu">No hay archivos en este filtro.</p></div>
      )}

      <div style={{ display: 'grid', gap: 14 }}>
        {arbolClientes.map((cliente) => {
          const clienteAbierto = clientesAbiertos[cliente.clientId] ?? true
          const totalCliente = cliente.meses.reduce((acc, [, filas]) => acc + filas.length, 0)
          const pendientesCliente = cliente.meses.reduce(
            (acc, [, filas]) => acc + filas.filter((f) => !f.reviewed).length,
            0,
          )

          return (
            <div key={cliente.clientId} className="tarjeta tarjeta-accion" style={{ padding: '14px 16px' }}>
              <button
                type="button"
                className="fila"
                style={{
                  width: '100%',
                  justifyContent: 'space-between',
                  background: 'transparent',
                  border: 0,
                  padding: '2px 0',
                  cursor: 'pointer',
                  color: 'inherit',
                }}
                aria-expanded={clienteAbierto}
                onClick={() => alternarCliente(cliente.clientId)}
              >
                <span style={{ fontWeight: 600, fontSize: '1.05rem' }}>
                  {clienteAbierto ? '▾' : '▸'} {cliente.nombre}
                  {cliente.rif ? <span className="mu" style={{ fontWeight: 400 }}> · {cliente.rif}</span> : null}
                </span>
                <span className="mu">
                  {totalCliente} archivo{totalCliente === 1 ? '' : 's'}
                  {pendientesCliente > 0 ? ` · ${pendientesCliente} pendiente${pendientesCliente === 1 ? '' : 's'}` : ''}
                </span>
              </button>

              {clienteAbierto && (
                <div style={{ display: 'grid', gap: 10, marginTop: 12, paddingLeft: 10 }}>
                  {cliente.meses.map(([ym, filas]) => {
                    const claveMesCliente = `${cliente.clientId}::${ym}`
                    const mesAbierto = mesesAbiertos[claveMesCliente] ?? true
                    const pendientesMes = filas.filter((f) => !f.reviewed).length

                    return (
                      <div
                        key={claveMesCliente}
                        style={{
                          border: '1px solid var(--ln)',
                          borderRadius: 10,
                          padding: '10px 14px',
                          background: 'color-mix(in srgb, var(--sf) 70%, var(--bg))',
                        }}
                      >
                        <button
                          type="button"
                          className="fila"
                          style={{
                            width: '100%',
                            justifyContent: 'space-between',
                            background: 'transparent',
                            border: 0,
                            padding: 0,
                            cursor: 'pointer',
                            color: 'inherit',
                          }}
                          aria-expanded={mesAbierto}
                          onClick={() => alternarMes(claveMesCliente)}
                        >
                          <span style={{ fontWeight: 600 }}>
                            {mesAbierto ? '▾' : '▸'} {etiquetaMes(ym)}
                          </span>
                          <span className="mu">
                            {filas.length} archivo{filas.length === 1 ? '' : 's'}
                            {pendientesMes > 0 ? ` · ${pendientesMes} pendiente${pendientesMes === 1 ? '' : 's'}` : ''}
                          </span>
                        </button>

                        {mesAbierto && (
                          <div className="tabla-wrap" style={{ marginTop: 8 }}>
                            <table>
                              <thead>
                                <tr>
                                  <th style={{ position: 'static' }}>Archivo / Referencia</th>
                                  <th style={{ position: 'static' }}>Categoría / Período</th>
                                  <th style={{ position: 'static' }}>Fecha</th>
                                  <th style={{ position: 'static' }}>Estado</th>
                                  <th style={{ position: 'static' }}>Acciones</th>
                                </tr>
                              </thead>
                              <tbody>
                                {filas.map((item) => {
                                  const ocupado = ocupadoId === item.id
                                  return (
                                    <tr key={item.id}>
                                      <td style={{ overflowWrap: 'anywhere' }}>
                                        {item.title}
                                        <br />
                                        <span className="mu">{item.file_name}</span>
                                        {item.notes && (
                                          <>
                                            <br />
                                            <span className="mu">Nota: {item.notes}</span>
                                          </>
                                        )}
                                      </td>
                                      <td className="mu" style={{ whiteSpace: 'nowrap' }}>
                                        {item.category}
                                        {item.period_label ? ` · ${item.period_label}` : ''}
                                      </td>
                                      <td className="mu" style={{ whiteSpace: 'nowrap' }}>
                                        {fecha(item.created_at)}
                                      </td>
                                      <td style={{ whiteSpace: 'nowrap' }}>
                                        {item.reviewed ? 'Revisado' : 'Pendiente'}
                                      </td>
                                      <td style={{ whiteSpace: 'nowrap' }}>
                                        <div className="fila" style={{ gap: 6, flexWrap: 'nowrap' }}>
                                          <button
                                            type="button"
                                            className="btn btn-chico"
                                            disabled={ocupado}
                                            onClick={() => void abrirArchivo(item)}
                                          >
                                            {ocupado ? 'Abriendo…' : 'Descargar'}
                                          </button>
                                          <button
                                            type="button"
                                            className="btn btn-sec btn-chico"
                                            disabled={ocupado}
                                            onClick={() => void alternarRevisado(item)}
                                          >
                                            {item.reviewed ? 'Marcar pendiente' : 'Marcar revisado'}
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
