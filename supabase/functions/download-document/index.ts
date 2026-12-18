// Función de servidor: entrega un enlace temporal de descarga SOLO si:
//  1) la persona inició sesión,
//  2) el documento es suyo (o es administradora),
//  3) su estatus es "active" y su cuenta no está archivada.
// Además registra la descarga en el historial.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const ALLOWED_ORIGINS = new Set([
  'https://oficina-contable-aa.github.io',
  'http://localhost:5173',
])

function corsHeaders(origin: string | null) {
  const allowOrigin = origin && ALLOWED_ORIGINS.has(origin)
    ? origin
    : 'https://oficina-contable-aa.github.io'
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
}

function aalDe(req: Request): string | null {
  try {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return payload.aal ?? null
  } catch {
    return null
  }
}

Deno.serve(async (req) => {
  const headers = corsHeaders(req.headers.get('Origin'))
  if (req.method === 'OPTIONS') return new Response('ok', { status: 200, headers })

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } })

  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const authHeader = req.headers.get('Authorization') ?? ''
    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user }, error: authError } = await userClient.auth.getUser()
    if (authError || !user) return json({ error: 'Debes iniciar sesión.' }, 401)

    const body = await req.json().catch(() => ({}))
    const documentId = body?.documentId ?? body?.document_id
    if (!documentId) return json({ error: 'Falta el documento.' }, 400)

    const admin = createClient(url, service)

    const { data: perfil, error: perfilError } = await admin
      .from('profiles')
      .select('role,status,archived')
      .eq('id', user.id)
      .single()
    if (perfilError || !perfil) return json({ error: 'Perfil no encontrado.' }, 403)

    const { data: doc, error: docError } = await admin
      .from('documents')
      .select('id,client_id,file_path,file_name')
      .eq('id', documentId)
      .single()
    if (docError || !doc) return json({ error: 'Documento no encontrado.' }, 404)

    const esAdmin = perfil.role === 'admin'
    if (esAdmin && Deno.env.get('REQUIRE_ADMIN_MFA') === 'true' && aalDe(req) !== 'aal2') {
      return json({ error: 'Se requiere verificación en dos pasos.', code: 'mfa_required' }, 403)
    }
    if (!esAdmin && doc.client_id !== user.id) {
      return json({ error: 'No tienes acceso a este documento.' }, 403)
    }

    const estado = String(perfil.status ?? '').toLowerCase()
    const activo = estado === 'active' || estado === 'activo'
    if (!esAdmin && (!activo || perfil.archived)) {
      return json({
        error: 'Tu cuenta tiene un pago pendiente. Contacta a la oficina para reactivarla.',
        code: 'blocked',
      }, 403)
    }

    const { data: firmado, error: signError } = await admin.storage
      .from('documents')
      .createSignedUrl(doc.file_path, 60, { download: doc.file_name ?? true })
    if (signError || !firmado?.signedUrl) {
      return json({ error: 'No se pudo generar la descarga.' }, 500)
    }

    if (!esAdmin) {
      const { error: logError } = await admin
        .from('download_logs')
        .insert({ document_id: doc.id, client_id: user.id })
      if (logError) console.error('download_logs insert error:', logError)
    }

    return json({ url: firmado.signedUrl, signed_url: firmado.signedUrl })
  } catch (e) {
    console.error(e)
    return json({ error: 'Error inesperado.' }, 500)
  }
})
 
