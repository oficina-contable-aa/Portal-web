import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return Response.json({ error: "No autorizado" }, { status: 401, headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Cliente con el JWT del usuario para identificar quién llama
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return Response.json({ error: "Sesión inválida" }, { status: 401, headers: corsHeaders });
    }

    const body = await req.json().catch(() => ({}));
    const resourceId = typeof body?.resourceId === "string" ? body.resourceId : null;
    if (!resourceId) {
      return Response.json({ error: "Falta resourceId" }, { status: 400, headers: corsHeaders });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Verificar estado del perfil
    const { data: perfil, error: perfilErr } = await adminClient
      .from("profiles")
      .select("role, status, archived")
      .eq("id", userData.user.id)
      .single();

    if (perfilErr || !perfil) {
      return Response.json({ error: "Perfil no encontrado" }, { status: 403, headers: corsHeaders });
    }

    const esAdmin = perfil.role === "admin";
    const clienteActivo = perfil.status === "active" && !perfil.archived;
    if (!esAdmin && !clienteActivo) {
      return Response.json({ error: "Cuenta inactiva o suspendida" }, { status: 403, headers: corsHeaders });
    }

    // Buscar el recurso
    let query = adminClient
      .from("resources")
      .select("id, file_path, file_name, published")
      .eq("id", resourceId);

    if (!esAdmin) {
      query = query.eq("published", true);
    }

    const { data: recurso, error: recErr } = await query.single();
    if (recErr || !recurso || !recurso.file_path) {
      return Response.json({ error: "Recurso o archivo no encontrado" }, { status: 404, headers: corsHeaders });
    }

    const { data: signed, error: signErr } = await adminClient.storage
      .from("resources")
      .createSignedUrl(recurso.file_path, 300);

    if (signErr || !signed?.signedUrl) {
      return Response.json({ error: "No se pudo firmar el archivo" }, { status: 500, headers: corsHeaders });
    }

    return Response.json(
      { url: signed.signedUrl, fileName: recurso.file_name },
      { headers: corsHeaders },
    );
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Error interno" }, { status: 500, headers: corsHeaders });
  }
});
