import { mensajeDeFuncion, supabase } from './supabase'

// "1,5 MB", "320 KB", "0,98 GB"
export function formatoBytes(n: number | null | undefined): string {
  const b = Number(n ?? 0)
  const f = (x: number) => new Intl.NumberFormat('es-VE', { maximumFractionDigits: 1 }).format(x)
  if (b < 1024) return `${b} B`
  if (b < 1024 ** 2) return `${f(b / 1024)} KB`
  if (b < 1024 ** 3) return `${f(b / 1024 ** 2)} MB`
  return `${f(b / 1024 ** 3)} GB`
}

// Abre un documento: "ver" lo muestra en una pestaña nueva (PDF, imágenes) y "descargar" lo baja.
// Usa la función de servidor "download-document" (enlace de 60 segundos). Devuelve null si salió bien
// o el mensaje de error.
export async function abrirDocumento(id: string, modo: 'ver' | 'descargar'): Promise<string | null> {
  // La pestaña se abre ya, dentro del clic, para que el navegador no la bloquee.
  const ventana = modo === 'ver' ? window.open('', '_blank') : null
  const { data, error } = await supabase.functions.invoke('download-document', {
    body: { documentId: id, inline: modo === 'ver' },
  })
  if (error || !data?.url) {
    ventana?.close()
    return mensajeDeFuncion(error, 'No se pudo abrir el documento.')
  }
  if (modo === 'ver') {
    if (!ventana) return 'Tu navegador bloqueó la ventana. Permite las ventanas emergentes o usa "Descargar".'
    ventana.opener = null
    ventana.location.href = data.url
  } else {
    window.location.assign(data.url)
  }
  return null
}

// ¿Se puede mostrar en el navegador?
export const sePuedeVer = (nombre: string | null | undefined) => /\.(pdf|png|jpe?g)$/i.test(nombre ?? '')
