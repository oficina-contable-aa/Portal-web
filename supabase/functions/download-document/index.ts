// Función de servidor: entrega un enlace temporal de descarga SOLO si:
//  1) la persona inició sesión,
//  2) el documento es suyo (o es administradora),
//  3) su estatus es "active" y su cuenta no está archivada.
// Además registra la descarga en el historial.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// Lee el nivel de seguridad (aal1 / aal2) del token ya validado.
function aalDe(req: Request): string | null {
  try {
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return payload.aal ?? null
  } catch { return null }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: { user } } = await userClient.auth.getUser()
    if (!user) return json({ error: 'Debes iniciar sesión.' }, 401)

    const { documentId } = await req.json()
    if (!documentId) return json({ error: 'Falta el documento.' }, 400)

    // Cliente con permisos altos: SOLO vive aquí, en el servidor.
    const admin = createClient(url, service)
    const { data: perfil } = await admin.from('profiles').select('role,status,archived').eq('id', user.id).single()
    const { data: doc } = await admin.from('documents')
      .select('id,client_id,file_path,file_name').eq('id', documentId).single()
    if (!perfil || !doc) return json({ error: 'Documento no encontrado.' }, 404)

    const esAdmin = perfil.role === 'admin'
    if (esAdmin && Deno.env.get('REQUIRE_ADMIN_MFA') === 'true' && aalDe(req) !== 'aal2') {
      return json({ error: 'Se requiere verificación en dos pasos.', code: 'mfa_required' }, 403)
    }
    if (!esAdmin && doc.client_id !== user.id) return json({ error: 'No tienes acceso a este documento.' }, 403)
    if (!esAdmin && (perfil.status !== 'active' || perfil.archived)) {
      return json({ error: 'Tu cuenta tiene un pago pendiente. Contacta a la oficina para reactivarla.', code: 'blocked' }, 403)
    }

    const { data: firmado, error } = await admin.storage.from('documents')
      .createSignedUrl(doc.file_path, 60, { download: doc.file_name ?? true })
    if (error || !firmado) return json({ error: 'No se pudo generar la descarga.' }, 500)

    if (!esAdmin) await admin.from('download_logs').insert({ document_id: doc.id, client_id: user.id })
    return json({ url: firmado.signedUrl })
  } catch (e) {
    console.error(e)
    return json({ error: 'Error inesperado.' }, 500)
  }
})
