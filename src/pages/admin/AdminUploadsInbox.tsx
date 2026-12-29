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
  return d.toLocaleDateString('es-VE', { month: 'long', year: 'numeric' })
}

const extraerPerfil = (p: SubidaCliente['profiles']): PerfilCliente | null => {
  if (!p) return null
  return Array.isArray(p) ? (p[0] ?? null) : p
}

export default function AdminUploadsInbox() {
  const [items, setItems] = useState<SubidaCliente[]>([])
  const [cargando, setCargando] = useState(true)
  const [filtro, setFiltro] = useState<FiltroRevision>('pendientes')
  const [mesSeleccionado, setMesSeleccionado] = useState<string>('todos')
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
      const primerMes = rows[0] ? claveMes(rows[0].created_at) : null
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

  const mesesDisponibles = useMemo(() => {
    const set = new Set(items.map((i) => claveMes(i.created_at)))
    return Array.from(set).sort().reverse()
  }, [items])

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return items.filter((item) => {
      if (filtro === 'pendientes' && item.reviewed) return false
      if (filtro === 'revisados' && !item.reviewed) return false
      if (mesSeleccionado !== 'todos' && claveMes(item.created_at) !== mesSeleccionado) return false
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
  }, [items, filtro, mesSeleccionado, busqueda])

  const gruposPorMes = useMemo(() => {
    const mapa = new Map<string, SubidaCliente[]>()
    for (const item of visibles) {
      const ym = claveMes(item.created_at)
      const lista = mapa.get(ym) ?? []
      lista.push(item)
      mapa.set(ym, lista)
    }
    return Array.from(mapa.entries()).sort(([a], [b]) => b.localeCompare(a))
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

  const alternarMes = (ym: string) => {
    setMesesAbiertos((prev) => ({ ...prev, [ym]: !(prev[ym] ?? true) }))
  }

  return (
    <section style={{ marginTop: 16 }}>
      <div className="fila" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: '2rem', margin: 0 }}>Bandeja de archivos de clientes</h2>
          <p className="mu" style={{ marginTop: 4 }}>
            Soportes enviados por clientes organizados en carpetas por mes ({pendientesCount} pendiente{pendientesCount === 1 ? '' : 's'} de revisión).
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
          style={{ flex: '1 1 260px' }}
        />
        <select
          aria-label="Filtrar por mes"
          value={mesSeleccionado}
          onChange={(e) => setMesSeleccionado(e.target.value)}
          style={{ width: 'auto', minWidth: 190 }}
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

      {!cargando && gruposPorMes.length === 0 && (
        <div className="tarjeta"><p className="mu">No hay archivos en este filtro.</p></div>
      )}

      <div style={{ display: 'grid', gap: 14 }}>
        {gruposPorMes.map(([ym, filas]) => {
          const abierta = mesesAbiertos[ym] ?? true
          const pendientesMes = filas.filter((f) => !f.reviewed).length
          return (
            <div key={ym} className="tarjeta" style={{ padding: '12px 16px' }}>
              <button
                type="button"
                className="fila"
                style={{
                  width: '100%',
                  justifyContent: 'space-between',
                  background: 'transparent',
                  border: 0,
                  padding: '4px 0',
                  cursor: 'pointer',
                  color: 'inherit',
                }}
                aria-expanded={abierta}
                onClick={() => alternarMes(ym)}
              >
                <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>
                  {abierta ? '▾' : '▸'} {etiquetaMes(ym)}
                </span>
                <span className="mu">
                  {filas.length} archivo{filas.length === 1 ? '' : 's'}
                  {pendientesMes > 0 ? ` · ${pendientesMes} pendiente${pendientesMes === 1 ? '' : 's'}` : ''}
                </span>
              </button>

              {abierta && (
                <div className="tabla-wrap" style={{ marginTop: 8 }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Cliente</th>
                        <th>Archivo / Referencia</th>
                        <th>Categoría / Período</th>
                        <th>Fecha</th>
                        <th>Estado</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filas.map((item) => {
                        const perfil = extraerPerfil(item.profiles)
                        const ocupado = ocupadoId === item.id
                        return (
                          <tr key={item.id}>
                            <td>
                              <strong>{perfil?.company_name ?? 'Cliente'}</strong>
                              {perfil?.rif && (
                                <>
                                  <br />
                                  <span className="mu">{perfil.rif}</span>
                                </>
                              )}
                            </td>
                            <td>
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
                            <td className="mu">
                              {item.category}
                              {item.period_label ? ` · ${item.period_label}` : ''}
                            </td>
                            <td className="mu">{fecha(item.created_at)}</td>
                            <td>{item.reviewed ? 'Revisado' : 'Pendiente'}</td>
                            <td>
                              <div className="fila" style={{ gap: 6, flexWrap: 'wrap' }}>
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
    </section>
  )
}
