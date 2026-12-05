// Descarga una tabla como archivo CSV que Excel abre bien (separador ";" y acentos correctos).
type Celda = string | number | null | undefined

export function descargarCSV(nombre: string, filas: Celda[][]) {
  const esc = (v: Celda) => {
    const s = String(v ?? '')
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const contenido = '\uFEFF' + filas.map((f) => f.map(esc).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  URL.revokeObjectURL(url)
}
