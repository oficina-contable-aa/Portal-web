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
import AdminFiscal from './admin/AdminFiscal'
import AdminDueDates from './admin/AdminDueDates'
import AdminTemplates from './admin/AdminTemplates'
import AdminResources from './admin/AdminResources'

const TODAS = [
  ['archivos', 'Archivos'],
  ['clientes', 'Clientes'],
  ['documentos', 'Subir documentos'],
  ['fiscal', 'Control fiscal'],
  ['vencimientos', 'Vencimientos'],
  ['formularios', 'Formularios'],
  ['recursos', 'Recursos'],
  ['historial', 'Historial de descargas'],
  ['importar', 'Importar Excel'],
  ['actividad', 'Actividad'],
  ['seguridad', 'Seguridad'],
] as const
type Pestana = (typeof TODAS)[number][0]
// Las pestañas de la Fase 2 se muestran según los módulos activos en config.ts
const PESTANAS = TODAS.filter(([id]) =>
  (['fiscal', 'vencimientos', 'formularios'].includes(id) ? CONFIG.moduloDatos : true) &&
  (id === 'recursos' ? CONFIG.moduloRecursos : true))

export default function Admin() {
  const { salir } = useAuth()
  const [activa, setActiva] = useState<Pestana>('archivos')
  // Cliente cuya carpeta se abre al pasar a la pestaña Archivos (por ejemplo, desde la lista de clientes)
  const [abrirCliente, setAbrirCliente] = useState<string | null>(null)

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
            <button key={id} className={activa === id ? 'btn' : 'btn btn-sec'} onClick={() => { if (id === 'archivos') setAbrirCliente(null); setActiva(id) }}
              aria-current={activa === id ? 'page' : undefined}>
              {nombre}
            </button>
          ))}
        </nav>
        {activa === 'archivos' && <AdminFiles clienteInicial={abrirCliente} />}
        {activa === 'clientes' && <AdminClients onVerArchivos={(id) => { setAbrirCliente(id); setActiva('archivos') }} />}
        {activa === 'documentos' && <AdminDocuments />}
        {activa === 'fiscal' && <AdminFiscal />}
        {activa === 'vencimientos' && <AdminDueDates />}
        {activa === 'formularios' && <AdminTemplates />}
        {activa === 'recursos' && <AdminResources />}
        {activa === 'historial' && <AdminDownloads />}
        {activa === 'importar' && <AdminImport />}
        {activa === 'actividad' && <AdminActivity />}
        {activa === 'seguridad' && <AdminSecurity />}
      </main>
    </>
  )
}
