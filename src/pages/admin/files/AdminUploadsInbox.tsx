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

const extraerPerfil = (p: SubidaCliente['profiles']): PerfilCliente | null => {
  if (!p) return null
  return Array.isArray(p) ? (p[0] ?? null) : p
}

export default function AdminUploadsInbox() {
  const [items, setItems] = useState<SubidaCliente[]>([])
  const [cargando, setCargando] = useState(true)
  const [filtro, setFiltro] = useState<FiltroRevision>('pendientes')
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
      setItems((data as unknown as SubidaCliente[]) ?? [])
    }
    setCargando(false)
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const pendientesCount = useMemo(() => items.filter((i) => !i.reviewed).length, [items])

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return items.filter((item) => {
      if (filtro === 'pendientes' && item.reviewed) return false
      if (filtro === 'revisados' && !item.reviewed) return false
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
  }, [items, filtro, busqueda])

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

  return (
    <section style={{ marginTop: 16 }}>
      <div className="fila" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: '2rem', margin: 0 }}>Bandeja de archivos de clientes</h2>
          <p className="mu" style={{ marginTop: 4 }}>
            Soportes enviados por clientes ({pendientesCount} pendiente{pendientesCount === 1 ? '' : 's'} de revisión).
          </p>
        </div>
        <button type="button" className="btn btn-sec btn-chico" onClick={cargar} disabled={cargando}>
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

      <div className="tarjeta" style={{ padding: '8px 16px' }}>
        <div className="tabla-wrap">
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
              {cargando && (
                <tr>
                  <td colSpan={6} className="mu">
                    Cargando bandeja…
                  </td>
                </tr>
              )}
              {!cargando && visibles.length === 0 && (
                <tr>
                  <td colSpan={6} className="mu">
                    No hay archivos en este filtro.
                  </td>
                </tr>
              )}
              {visibles.map((item) => {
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
                          onClick={() => abrirArchivo(item)}
                        >
                          {ocupado ? 'Abriendo…' : 'Descargar'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sec btn-chico"
                          disabled={ocupado}
                          onClick={() => alternarRevisado(item)}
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
      </div>
    </section>
  )
}
