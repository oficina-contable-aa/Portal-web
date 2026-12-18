// Función de servidor (OPCIONAL): avisa por correo al cliente que tiene documentos nuevos.
// Usa Gmail SMTP. Secretos necesarios en Supabase (Edge Functions > Secrets):
//   GMAIL_USER         -> correo Gmail remitente (con 2FA activa)
//   GMAIL_APP_PASSWORD -> contraseña de aplicación de 16 caracteres
//   MAIL_FROM_NAME     -> (opcional) nombre del remitente
//   SITE_URL           -> dirección del portal, ej. https://oficina-contable-aa.github.io/Portal-web
import { createClient } from 'jsr:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const html = (s: string) => s.replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>')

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

    const gmailUser = Deno.env.get('GMAIL_USER')
    const gmailPass = Deno.env.get('GMAIL_APP_PASSWORD')
    if (!gmailUser || !gmailPass) {
      return json({ skipped: 'El correo de avisos aún no está configurado.' })
    }

    const { clientId, cantidad, periodo } = await req.json()
    const { data: cli } = await admin.from('profiles')
      .select('email,company_name,status,archived').eq('id', clientId).single()
    if (!cli?.email) return json({ error: 'Cliente no encontrado.' }, 404)
    if (cli.status !== 'active' || cli.archived) {
      return json({ skipped: 'El cliente no está activo; no se envió aviso.' })
    }

    const sitio = (Deno.env.get('SITE_URL') ?? '').replace(/\/+$/, '')
    const remitenteNombre = Deno.env.get('MAIL_FROM_NAME') ?? 'Alfredo Solórzano y Asociados'
    const n = Number(cantidad) || 1
    const cuerpo = `<p>Hola, ${html(cli.company_name ?? '')}.</p>
<p>Ya ${n === 1 ? 'está disponible 1 documento nuevo' : `están disponibles ${n} documentos nuevos`}${periodo ? ` (${html(String(periodo))})` : ''} en su portal.</p>
${sitio ? `<p><a href="${html(sitio)}/#/portal">Ingresar al portal</a></p>` : ''}
<p>${html(remitenteNombre)}</p>`

    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: gmailUser, pass: gmailPass },
    })

    await transporter.sendMail({
      from: `"${remitenteNombre}" <${gmailUser}>`,
      to: cli.email,
      subject: 'Tienes documentos nuevos disponibles',
      html: cuerpo,
    })

    return json({ ok: true })
  } catch (e) {
    console.error(e)
    return json({ error: 'Error inesperado al enviar el correo.' }, 500)
  }
})
