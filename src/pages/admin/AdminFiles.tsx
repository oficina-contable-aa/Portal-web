import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import CarpetasClientes from './files/CarpetasClientes'
import CarpetaCliente from './files/CarpetaCliente'
import type { Carpeta } from './files/tipos'

type Stat = { client_id: string; file_count: number; total_bytes: number; last_upload_at: string | null }
type Perfil = { id: string; company_name: string | null; rif: string | null; status: Carpeta['status']; archived: boolean }

// Pestaña "Archivos": explorador tipo nube. Carpetas de clientes -> (período o categoría) -> archivos.
// Solo para administradores; la seguridad real está en las reglas RLS y en las funciones de servidor.
export default function AdminFiles({ clienteInicial }: { clienteInicial?: string | null }) {
  const [carpetas, setCarpetas] = useState<Carpeta[]>([])
  const [cargando, setCargando] = useState(true)
  const [abierto, setAbierto] = useState<string | null>(clienteInicial ?? null)
  const [grupo, setGrupo] = useState<string | null>(null)

  const cargarCarpetas = useCallback(async () => {
    const [p, s] = await Promise.all([
      supabase.from('profiles').select('id,company_name,rif,status,archived').eq('role', 'client').order('company_name'),
      supabase.from('client_folder_stats').select('client_id,file_count,total_bytes,last_upload_at'),
    ])
    const stats = new Map(((s.data as Stat[]) ?? []).map((x) => [x.client_id, x]))
    setCarpetas(((p.data as Perfil[]) ?? []).map((c) => {
      const st = stats.get(c.id)
      return {
        client_id: c.id, company_name: c.company_name, rif: c.rif, status: c.status, archived: c.archived,
        file_count: st?.file_count ?? 0, total_bytes: Number(st?.total_bytes ?? 0), last_upload_at: st?.last_upload_at ?? null,
      }
    }))
    setCargando(false)
  }, [])
  useEffect(() => { cargarCarpetas() }, [cargarCarpetas])

  const carpeta = carpetas.find((c) => c.client_id === abierto) ?? null

  const abrirCliente = (id: string) => { setAbierto(id); setGrupo(null) }
  const irARaiz = () => { setAbierto(null); setGrupo(null) }

  return (
    <>
      <h1 style={{ fontSize: '2.6rem', marginBottom: 8 }}>Archivos</h1>
      <nav className="migas" aria-label="Ruta de carpetas">
        <button className="miga" onClick={irARaiz} aria-current={!abierto ? 'page' : undefined}>Todos los clientes</button>
        {abierto && (
          <>
            <span aria-hidden="true">›</span>
            <button className="miga" onClick={() => setGrupo(null)} aria-current={!grupo ? 'page' : undefined}>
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
        <CarpetaCliente key={carpeta.client_id} carpeta={carpeta} carpetas={carpetas} grupo={grupo}
          onGrupo={setGrupo} onCambio={cargarCarpetas} onVolver={irARaiz} />
      )}
      {abierto && !carpeta && !cargando && (
        <div className="tarjeta"><p className="mu">No se encontró ese cliente. <button className="miga" onClick={irARaiz}>Volver a todos los clientes</button></p></div>
      )}
    </>
  )
}
