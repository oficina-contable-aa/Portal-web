import { useState } from 'react'
import Logo from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import { useAuth } from '../lib/auth'
import { CONFIG } from '../config'
import AdminFiles from './admin/AdminFiles'
import AdminClients from './admin/AdminClients'
import AdminDocuments from './admin/AdminDocuments'
import AdminDownloads from './admin/AdminDownloads'
import AdminImport from './admin/AdminImport'
import AdminActivity from './admin/AdminActivity'
import AdminSecurity from './admin/AdminSecurity'
import AdminResources from './admin/AdminResources'
import AdminUploadsInbox from './admin/AdminUploadsInbox'

const TODAS = [
  ['archivos', 'Archivos'],
  ['clientes', 'Clientes'],
  ['nuevo-cliente', 'Nuevo cliente'],
  ['documentos', 'Subir documentos'],
  ['subidas', 'Subidas de clientes'],
  ['recursos', 'Cartelera informativa'],
  ['historial', 'Historial de descargas'],
  ['importar', 'Importar Excel'],
  ['actividad', 'Actividad'],
  ['seguridad', 'Seguridad'],
] as const

type Pestana = (typeof TODAS)[number][0]

const PESTANAS = TODAS.filter(([id]) =>
  id === 'recursos' ? CONFIG.moduloRecursos !== false : true,
)

export default function Admin() {
  const { salir } = useAuth()
  const [activa, setActiva] = useState<Pestana>('archivos')
  const [abrirCliente, setAbrirCliente] = useState<string | null>(null)
  const [clienteVersion, setClienteVersion] = useState(0)

  return (
    <div className="admin-page">
      <div className="barra-wrap">
        <header className="contenedor barra">
          <Logo />
          <div className="acciones">
            <span className="chip ok">Administrador</span>
            <ThemeToggle />
            <button className="btn btn-sec" onClick={salir}>Salir</button>
          </div>
        </header>
      </div>

      <div className="admin-shell">
        <aside className="admin-sidebar" aria-label="Secciones del panel">
          {PESTANAS.map(([id, nombre]) => {
            const esActiva = activa === id
            return (
              <button
                key={id}
                type="button"
                className={esActiva ? 'admin-nav-item is-active' : 'admin-nav-item'}
                onClick={() => {
                  if (id === 'archivos') setAbrirCliente(null)
                  setActiva(id)
                }}
                aria-current={esActiva ? 'page' : undefined}
              >
                {nombre}
              </button>
            )
          })}
        </aside>

        <main className="admin-main">
          {activa === 'archivos' && <AdminFiles clienteInicial={abrirCliente} />}
          {activa === 'clientes' && (
            <AdminClients
              key={`lista-${clienteVersion}`}
              modo="lista"
              onVerArchivos={(id) => {
                setAbrirCliente(id)
                setActiva('archivos')
              }}
              onIrNuevoCliente={() => setActiva('nuevo-cliente')}
            />
          )}
          {activa === 'nuevo-cliente' && (
            <AdminClients
              modo="crear"
              onClienteCreado={() => {
                setClienteVersion((v) => v + 1)
                setActiva('clientes')
              }}
            />
          )}
          {activa === 'documentos' && <AdminDocuments />}
          {activa === 'subidas' && <AdminUploadsInbox />}
          {activa === 'recursos' && <AdminResources />}
          {activa === 'historial' && <AdminDownloads />}
          {activa === 'importar' && <AdminImport />}
          {activa === 'actividad' && <AdminActivity />}
          {activa === 'seguridad' && <AdminSecurity />}
        </main>
      </div>
    </div>
  )
}
