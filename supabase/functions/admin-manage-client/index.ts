// Función de servidor: archivar, restaurar o ELIMINAR un cliente (solo administradores).
//  - archive:   bloquea su acceso y lo oculta, pero conserva documentos e historial.
//  - unarchive: restaura el acceso.
//  - delete:    borra sus archivos, su usuario, sus documentos y su historial. No se puede deshacer.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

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

    const { action, clientId } = await req.json()
    if (!['archive', 'unarchive', 'delete'].includes(action)) return json({ error: 'Acción no válida.' }, 400)
    if (!clientId || clientId === user.id) return json({ error: 'No puedes modificar tu propia cuenta.' }, 400)

    const { data: cli } = await admin.from('profiles')
      .select('id,role,company_name,email').eq('id', clientId).single()
    if (!cli) return json({ error: 'Cliente no encontrado.' }, 404)
    if (cli.role !== 'client') return json({ error: 'Solo se pueden gestionar clientes.' }, 400)

    const auditar = (accion: string, detalles: Record<string, unknown> = {}) =>
      admin.from('audit_log').insert({
        actor_id: user.id, actor_email: quien.email, action: accion,
        target_id: clientId, target_name: cli.company_name, details: { email: cli.email, ...detalles },
      })

    if (action === 'archive' || action === 'unarchive') {
      const archivar = action === 'archive'
      const { error } = await admin.from('profiles').update({ archived: archivar }).eq('id', clientId)
      if (error) return json({ error: 'No se pudo actualizar el cliente.' }, 500)
      // Bloquea (o desbloquea) el inicio de sesión del cliente.
      await admin.auth.admin.updateUserById(clientId, { ban_duration: archivar ? '876000h' : 'none' })
      await auditar(archivar ? 'archive_client' : 'unarchive_client')
      return json({ ok: true })
    }

    // --- Eliminar: primero los archivos; si algo falla, se detiene sin borrar el usuario ---
    const bucket = admin.storage.from('documents')
    for (let i = 0; i < 50; i++) {
      const { data: lista, error: errLista } = await bucket.list(clientId, { limit: 100 })
      if (errLista) return json({ error: 'No se pudieron leer los archivos del cliente. No se borró nada.' }, 500)
      if (!lista || lista.length === 0) break
      const { error: errBorrar } = await bucket.remove(lista.map((f) => `${clientId}/${f.name}`))
      if (errBorrar) return json({ error: 'No se pudieron borrar los archivos. No se borró el cliente.' }, 500)
    }
    const { error: errUsuario } = await admin.auth.admin.deleteUser(clientId)
    if (errUsuario) return json({ error: 'Se borraron los archivos, pero falló el borrado del usuario.' }, 500)
    await auditar('delete_client')
    return json({ ok: true })
  } catch (e) {
    console.error(e)
    return json({ error: 'Error inesperado.' }, 500)
  }
})
