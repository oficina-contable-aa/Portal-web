// Función de servidor: crea un cliente nuevo (solo administradores).
// Envía una invitación por correo para que el cliente cree su propia contraseña.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const ESTATUS = ['active', 'payment_notice', 'suspended']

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

    const admin = createClient(url, service)
    const { data: quien } = await admin.from('profiles').select('role,email').eq('id', user.id).single()
    if (quien?.role !== 'admin') return json({ error: 'Solo administradores.' }, 403)
    if (Deno.env.get('REQUIRE_ADMIN_MFA') === 'true' && aalDe(req) !== 'aal2') {
      return json({ error: 'Se requiere verificación en dos pasos.', code: 'mfa_required' }, 403)
    }

    const b = await req.json()
    const email = String(b.email ?? '').trim().toLowerCase()
    const empresa = String(b.company_name ?? '').trim()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Correo no válido.' }, 400)
    if (!empresa) return json({ error: 'Falta el nombre del cliente.' }, 400)
    const status = ESTATUS.includes(b.status) ? b.status : 'active'
    const redirectTo = typeof b.redirectTo === 'string' ? b.redirectTo : undefined

    const { data: inv, error: errInv } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo })
    if (errInv || !inv?.user) {
      const yaExiste = /already|registered|exists/i.test(errInv?.message ?? '')
      const limite = /rate|limit|too many/i.test(errInv?.message ?? '')
      return json({
        error: yaExiste ? 'Ya existe un usuario con ese correo.'
          : limite ? 'Se alcanzó el límite de correos por hora. Espera un poco e intenta de nuevo.'
          : (errInv?.message ?? 'No se pudo invitar.'),
      }, yaExiste ? 409 : limite ? 429 : 400)
    }

    const { error: errPerfil } = await admin.from('profiles').upsert({
      id: inv.user.id, role: 'client', email, company_name: empresa,
      rif: b.rif || null, contact_name: b.contact_name || null,
      whatsapp: b.whatsapp || null, status,
    })
    if (errPerfil) return json({ error: 'Se invitó al usuario, pero falló el perfil: ' + errPerfil.message }, 500)

    if (b.notes) await admin.from('client_notes').upsert({ client_id: inv.user.id, note: String(b.notes) })
    await admin.from('audit_log').insert({
      actor_id: user.id, actor_email: quien.email, action: 'create_client',
      target_id: inv.user.id, target_name: empresa, details: { email },
    })
    return json({ id: inv.user.id })
  } catch (e) {
    console.error(e)
    return json({ error: 'Error inesperado.' }, 500)
  }
})
