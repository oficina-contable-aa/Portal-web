import { useState } from 'react'
import readXlsxFile from 'read-excel-file'
import { crearCliente } from '../../lib/clients'
import { ESTATUS, type Estatus } from '../../config'

type Fila = {
  fila: number; company_name: string; rif: string; contact_name: string
  email: string; whatsapp: string; status: Estatus; notes: string
  errores: string[]; resultado?: string
}

const texto = (c: unknown) => String(c ?? '').trim()
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const MAPA_ESTATUS: Record<string, Estatus> = {
  '': 'active', activo: 'active', aviso: 'payment_notice',
  'aviso de pago pendiente': 'payment_notice', suspendido: 'suspended',
}

// Lee la hoja "Importar clientes" de la plantilla de Excel.
async function leerExcel(file: File) {
  try { return await readXlsxFile(file, { sheet: 'Importar clientes' }) }
  catch { return await readXlsxFile(file) } // si no existe esa hoja, usa la primera
}

export default function AdminImport() {
  const [filas, setFilas] = useState<Fila[]>([])
  const [error, setError] = useState('')
  const [importando, setImportando] = useState(false)
  const [terminado, setTerminado] = useState(false)

  const cargarArchivo = async (file: File | undefined) => {
    if (!file) return
    setError(''); setTerminado(false); setFilas([])
    try {
      const datos = await leerExcel(file)
      const vistos = new Set<string>()
      const res: Fila[] = []
      datos.slice(1).forEach((r, i) => {
        const [nombre, rif, contacto, correo, wsp, estado, notas] = r.map(texto)
        if (![nombre, correo].some(Boolean)) return // fila vacía
        if (nombre.toUpperCase().includes('(EJEMPLO)')) return // fila de ejemplo de la plantilla
        const errores: string[] = []
        const email = correo.toLowerCase()
        if (!nombre) errores.push('Falta el nombre')
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errores.push('Correo no válido')
        else if (vistos.has(email)) errores.push('Correo repetido en el archivo')
        vistos.add(email)
        const status = MAPA_ESTATUS[norm(estado)]
        if (!status) errores.push('Estatus no válido')
        res.push({ fila: i + 2, company_name: nombre, rif, contact_name: contacto, email, whatsapp: wsp,
          status: status ?? 'active', notes: notas, errores })
      })
      if (res.length === 0) setError('No se encontraron clientes en el archivo.')
      setFilas(res)
    } catch {
      setError('No se pudo leer el archivo. Usa un Excel (.xlsx) basado en la plantilla.')
    }
  }

  const validas = filas.filter((f) => f.errores.length === 0 && !f.resultado)

  const importar = async () => {
    setImportando(true)
    const copia = [...filas]
    for (const f of copia) {
      if (f.errores.length > 0 || f.resultado) continue
      const err = await crearCliente({
        company_name: f.company_name, email: f.email, rif: f.rif, contact_name: f.contact_name,
        whatsapp: f.whatsapp, notes: f.notes, status: f.status,
      })
      f.resultado = err ?? 'Creado'
      setFilas([...copia])
      if (err && /límite|limite/i.test(err)) { setError('Se alcanzó el límite de correos por hora. Espera y vuelve a importar las filas pendientes.'); break }
      await new Promise((r) => setTimeout(r, 700)) // pausa breve entre invitaciones
    }
    setImportando(false); setTerminado(true)
  }

  return (
    <>
      <h1 style={{ fontSize: '2.6rem', marginBottom: 16 }}>Importar clientes desde Excel</h1>
      <div className="tarjeta">
        <p className="mu">
          Usa la plantilla (hoja "Importar clientes"). Primero verás una vista previa con las validaciones y recién
          después se crean los clientes. A cada uno se le envía una invitación por correo; las contraseñas nunca van en el Excel.
        </p>
        <div className="campo">
          <label htmlFor="xl">Archivo de Excel (.xlsx)</label>
          <input id="xl" type="file" accept=".xlsx" onChange={(e) => cargarArchivo(e.target.files?.[0])} />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </div>

      {filas.length > 0 && (
        <div className="tarjeta" style={{ padding: '8px 16px', marginTop: 24 }}>
          <div className="tabla-wrap">
            <table>
              <thead><tr><th>Fila</th><th>Cliente</th><th>Correo</th><th>Estatus</th><th>Resultado</th></tr></thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.fila}>
                    <td>{f.fila}</td><td>{f.company_name}</td><td className="mu">{f.email}</td>
                    <td>{ESTATUS[f.status].label}</td>
                    <td>
                      {f.errores.length > 0
                        ? <span className="error" style={{ margin: 0 }}>{f.errores.join(', ')}</span>
                        : f.resultado
                          ? <span className={f.resultado === 'Creado' ? 'exito' : 'error'} style={{ margin: 0 }}>{f.resultado}</span>
                          : <span className="mu">Listo para importar</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ padding: '16px 0' }}>
            <button className="btn" onClick={importar} disabled={importando || validas.length === 0}>
              {importando ? 'Importando…' : `Importar ${validas.length} cliente(s)`}
            </button>
            {terminado && <p className="exito" role="status">Proceso terminado. Revisa la columna "Resultado".</p>}
          </div>
        </div>
      )}
    </>
  )
}
