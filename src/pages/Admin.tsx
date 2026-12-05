import { useState } from 'react'
import Logo from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import { useAuth } from '../lib/auth'
import AdminClients from './admin/AdminClients'
import AdminDocuments from './admin/AdminDocuments'
import AdminDownloads from './admin/AdminDownloads'
import AdminImport from './admin/AdminImport'
import AdminActivity from './admin/AdminActivity'
import AdminSecurity from './admin/AdminSecurity'

const PESTANAS = [
  ['clientes', 'Clientes'],
  ['documentos', 'Documentos'],
  ['historial', 'Historial de descargas'],
  ['importar', 'Importar Excel'],
  ['actividad', 'Actividad'],
  ['seguridad', 'Seguridad'],
] as const
type Pestana = (typeof PESTANAS)[number][0]

export default function Admin() {
  const { salir } = useAuth()
  const [activa, setActiva] = useState<Pestana>('clientes')

  return (
    <>
      <header className="contenedor barra">
        <Logo />
        <div className="acciones">
          <span className="chip ok">Administrador</span>
          <ThemeToggle />
          <button className="btn btn-sec" onClick={salir}>Salir</button>
        </div>
      </header>
      <main className="contenedor" style={{ paddingBottom: 64 }}>
        <nav className="pestanas" aria-label="Secciones del panel">
          {PESTANAS.map(([id, nombre]) => (
            <button key={id} className={activa === id ? 'btn' : 'btn btn-sec'} onClick={() => setActiva(id)}
              aria-current={activa === id ? 'page' : undefined}>
              {nombre}
            </button>
          ))}
        </nav>
        {activa === 'clientes' && <AdminClients />}
        {activa === 'documentos' && <AdminDocuments />}
        {activa === 'historial' && <AdminDownloads />}
        {activa === 'importar' && <AdminImport />}
        {activa === 'actividad' && <AdminActivity />}
        {activa === 'seguridad' && <AdminSecurity />}
      </main>
    </>
  )
}
