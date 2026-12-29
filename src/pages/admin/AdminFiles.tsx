import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import CarpetasClientes from './files/CarpetasClientes'
import CarpetaCliente from './files/CarpetaCliente'
import type { Carpeta } from './files/tipos'

type Stat = { client_id: string; file_count: number; total_bytes: number; last_upload_at: string | null }
type Perfil = { id: string; company_name: string | null; rif: string | null; status: Carpeta['status']; archived: boolean }
type DocPeriodo = { client_id: string; period_label: string | null; created_at: string }

const STORAGE_KEY_PREFIX = 'admin_month_folders_'

const mesDesdeIso = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const etiquetaMes = (ym: string) => {
  const [y, m] = ym.split('-')
  const d = new Date(Number(y), Number(m) - 1, 1)
  if (Number.isNaN(d.getTime())) return ym
  return d.toLocaleDateString('es-VE', { month: 'long', year: 'numeric' })
}

const leerCarpetasMes = (clientId: string): string[] => {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${clientId}`)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

const guardarCarpetasMes = (clientId: string, meses: string[]) => {
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${clientId}`, JSON.stringify(Array.from(new Set(meses)).sort().reverse()))
  } catch {
    // Ignorar errores de almacenamiento local
  }
}

export default function AdminFiles({ clienteInicial }: { clienteInicial?: string | null }) {
  const [carpetas, setCarpetas] = useState<Carpeta[]>([])
  const [periodosPorCliente, setPeriodosPorCliente] = useState<Record<string, string[]>>({})
  const [carpetasManuales, setCarpetasManuales] = useState<string[]>([])
  const [nuevoMes, setNuevoMes] = useState(() => {
    const ahora = new Date()
    return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`
  })
  const [cargando, setCargando] = useState(true)
  const [abierto, setAbierto] = useState<string | null>(clienteInicial ?? null)
  const [grupo, setGrupo] = useState<string | null>(null)

  const cargarCarpetas = useCallback(async () => {
    const [p, s, docs] = await Promise.all([
      supabase.from('profiles').select('id,company_name,rif,status,archived').eq('role', 'client').order('company_name'),
      supabase.from('client_folder_stats').select('client_id,file_count,total_bytes,last_upload_at'),
      supabase.from('documents').select('client_id,period_label,created_at'),
    ])
    const stats = new Map(((s.data as Stat[]) ?? []).map((x) => [x.client_id, x]))
    setCarpetas(((p.data as Perfil[]) ?? []).map((c) => {
      const st = stats.get(c.id)
      return {
        client_id: c.id, company_name: c.company_name, rif: c.rif, status: c.status, archived: c.archived,
        file_count: st?.file_count ?? 0, total_bytes: Number(st?.total_bytes ?? 0), last_upload_at: st?.last_upload_at ?? null,
      }
    }))

    const mapaPeriodos: Record<string, Set<string>> = {}
    for (const row of (docs.data as DocPeriodo[]) ?? []) {
      const ym = mesDesdeIso(row.created_at)
      if (!ym) continue
      if (!mapaPeriodos[row.client_id]) mapaPeriodos[row.client_id] = new Set()
      mapaPeriodos[row.client_id].add(ym)
    }
    setPeriodosPorCliente(
      Object.fromEntries(Object.entries(mapaPeriodos).map(([id, set]) => [id, Array.from(set).sort().reverse()])),
    )
    setCargando(false)
  }, [])

  useEffect(() => {
    void cargarCarpetas()
  }, [cargarCarpetas])

  useEffect(() => {
    if (abierto) {
      setCarpetasManuales(leerCarpetasMes(abierto))
    } else {
      setCarpetasManuales([])
    }
  }, [abierto])

  const carpeta = carpetas.find((c) => c.client_id === abierto) ?? null

  const mesesDisponibles = useMemo(() => {
    if (!abierto) return []
    const combinados = new Set([...carpetasManuales, ...(periodosPorCliente[abierto] ?? [])])
    return Array.from(combinados).sort().reverse()
  }, [abierto, carpetasManuales, periodosPorCliente])

  const crearCarpetaMes = (e: FormEvent) => {
    e.preventDefault()
    if (!abierto || !/^\d{4}-\d{2}$/.test(nuevoMes)) return
    const actualizadas = Array.from(new Set([...carpetasManuales, nuevoMes])).sort().reverse()
    setCarpetasManuales(actualizadas)
    guardarCarpetasMes(abierto, actualizadas)
    setGrupo(etiquetaMes(nuevoMes))
  }

  const abrirCliente = (id: string) => { setAbierto(id); setGrupo(null) }
  const irARaiz = () => { setAbierto(null); setGrupo(null) }

  return (
    <>
      <h1 style={{ fontSize: '2.6rem', marginBottom: 8 }}>Archivos</h1>
      <nav className="migas" aria-label="Ruta de carpetas">
        <button type="button" className="miga" onClick={irARaiz} aria-current={!abierto ? 'page' : undefined}>Todos los clientes</button>
        {abierto && (
          <>
            <span aria-hidden="true">›</span>
            <button type="button" className="miga" onClick={() => setGrupo(null)} aria-current={!grupo ? 'page' : undefined}>
              {carpeta?.company_name ?? 'Cliente'}
            </button>
          </>
        )}
        {abierto && grupo && (
          <>
            <span aria-hidden="true">›</span>
            <span className="miga" aria-current="page">{grupo}</span>
          </>
        )}
      </nav>

      {!abierto && (
        <CarpetasClientes carpetas={carpetas} cargando={cargando} onAbrir={abrirCliente} />
      )}

      {abierto && carpeta && (
        <>
          <section className="tarjeta" style={{ marginBottom: 16 }}>
            <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
              <div>
                <h2 style={{ fontSize: '1.5rem' }}>Carpetas por mes</h2>
                <p className="mu" style={{ marginTop: 2 }}>
                  Crea o selecciona una carpeta mensual para organizar los documentos de {carpeta.company_name ?? 'este cliente'}.
                </p>
              </div>
              <form className="fila" onSubmit={crearCarpetaMes}>
                <label htmlFor="nuevo-mes" className="sr">Mes de la carpeta</label>
                <input
                  id="nuevo-mes"
                  type="month"
                  value={nuevoMes}
                  onChange={(e) => setNuevoMes(e.target.value)}
                  style={{ width: 'auto' }}
                />
                <button type="submit" className="btn btn-chico">Crear carpeta</button>
              </form>
            </div>

            <div className="fila" style={{ marginTop: 12 }}>
              <button
                type="button"
                className={!grupo ? 'btn btn-chico' : 'btn btn-sec btn-chico'}
                onClick={() => setGrupo(null)}
              >
                Todos los meses
              </button>
              {mesesDisponibles.map((ym) => {
                const etiqueta = etiquetaMes(ym)
                return (
                  <button
                    key={ym}
                    type="button"
                    className={grupo === etiqueta ? 'btn btn-chico' : 'btn btn-sec btn-chico'}
                    onClick={() => setGrupo(etiqueta)}
                  >
                    {etiqueta}
                  </button>
                )
              })}
            </div>
          </section>

          <CarpetaCliente
            key={carpeta.client_id}
            carpeta={carpeta}
            carpetas={carpetas}
            grupo={grupo}
            onGrupo={setGrupo}
            onCambio={() => void cargarCarpetas()}
            onVolver={irARaiz}
          />
        </>
      )}

      {abierto && !carpeta && !cargando && (
        <div className="tarjeta"><p className="mu">No se encontró ese cliente. <button type="button" className="miga" onClick={irARaiz}>Volver a todos los clientes</button></p></div>
      )}
    </>
  )
}
