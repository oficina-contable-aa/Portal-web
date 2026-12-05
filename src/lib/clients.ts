import { mensajeDeFuncion, supabase } from './supabase'
import type { Estatus } from '../config'

export type NuevoCliente = {
  company_name: string
  email: string
  rif?: string
  contact_name?: string
  whatsapp?: string
  notes?: string
  status: Estatus
}

// Crea un cliente y le envía una invitación por correo.
// Devuelve null si todo salió bien, o el mensaje de error.
export async function crearCliente(d: NuevoCliente): Promise<string | null> {
  const { error } = await supabase.functions.invoke('admin-create-client', {
    body: { ...d, redirectTo: `${window.location.origin}/nueva-contrasena` },
  })
  return error ? mensajeDeFuncion(error, 'No se pudo crear el cliente.') : null
}

// Archivar, restaurar o eliminar un cliente. Devuelve null si salió bien, o el error.
export async function gestionarCliente(
  action: 'archive' | 'unarchive' | 'delete',
  clientId: string,
): Promise<string | null> {
  const { error } = await supabase.functions.invoke('admin-manage-client', { body: { action, clientId } })
  return error ? mensajeDeFuncion(error, 'No se pudo completar la acción.') : null
}

// Aviso por correo de documentos nuevos (opcional). Devuelve un mensaje para mostrar.
export async function avisarDocumentos(clientId: string, cantidad: number, periodo: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke('notify-new-documents', {
    body: { clientId, cantidad, periodo },
  })
  if (error) return await mensajeDeFuncion(error, 'No se pudo enviar el aviso por correo.')
  if (data?.skipped) return data.skipped as string
  return 'Aviso enviado por correo.'
}
