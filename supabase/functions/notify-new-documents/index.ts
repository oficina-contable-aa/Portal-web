// Función de servidor (OPCIONAL): avisa por correo al cliente que tiene documentos nuevos.
// Usa la API de Brevo. Secretos necesarios en Supabase (Edge Functions > Secrets):
//   BREVO_API_KEY  -> clave de API de Brevo
//   MAIL_FROM      -> correo remitente verificado en Brevo
//   MAIL_FROM_NAME -> (opcional) nombre del remitente
//   SITE_URL       -> dirección del portal, ej. https://tu-sitio.netlify.app
import { createClient } from 'jsr:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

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
    const { data: quien } = await admin.from('profiles').select('role').eq('id', user.id).single()
    if (quien?.role !== 'admin') return json({ error: 'Solo administradores.' }, 403)
    if (Deno.env.get('REQUIRE_ADMIN_MFA') === 'true' && aalDe(req) !== 'aal2') {
      return json({ error: 'Se requiere verificación en dos pasos.', code: 'mfa_required' }, 403)
    }

    const llave = Deno.env.get('BREVO_API_KEY')
    const remitente = Deno.env.get('MAIL_FROM')
    if (!llave || !remitente) return json({ skipped: 'El correo de avisos aún no está configurado.' })

    const { clientId, cantidad, periodo } = await req.json()
    const { data: cli } = await admin.from('profiles')
      .select('email,company_name,status,archived').eq('id', clientId).single()
    if (!cli?.email) return json({ error: 'Cliente no encontrado.' }, 404)
    if (cli.status !== 'active' || cli.archived) return json({ skipped: 'El cliente no está activo; no se envió aviso.' })

    const sitio = Deno.env.get('SITE_URL') ?? ''
    const n = Number(cantidad) || 1
    const cuerpo = `<p>Hola, ${html(cli.company_name ?? '')}.</p>
<p>Ya ${n === 1 ? 'está disponible 1 documento nuevo' : `están disponibles ${n} documentos nuevos`}${periodo ? ` (${html(String(periodo))})` : ''} en su portal.</p>
${sitio ? `<p><a href="${html(sitio)}/ingresar">Ingresar al portal</a></p>` : ''}
<p>${html(Deno.env.get('MAIL_FROM_NAME') ?? 'Alfredo Solórzano y Asociados')}</p>`

    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': llave, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: Deno.env.get('MAIL_FROM_NAME') ?? 'Alfredo Solórzano y Asociados', email: remitente },
        to: [{ email: cli.email, name: cli.company_name ?? cli.email }],
        subject: 'Tienes documentos nuevos disponibles',
        htmlContent: cuerpo,
      }),
    })
    if (!r.ok) return json({ error: 'El servicio de correo rechazó el envío.' }, 502)
    return json({ ok: true })
  } catch (e) {
    console.error(e)
    return json({ error: 'Error inesperado.' }, 500)
  }
})
