-- =====================================================================
-- EXIGIR VERIFICACIÓN EN DOS PASOS A LOS ADMINISTRADORES (en la base de datos)
--
-- ⚠ EJECUTAR SOLO DESPUÉS de que los DOS administradores hayan registrado su
--   teléfono en el panel (pestaña "Seguridad") y hayan entrado con su código.
--   Si lo ejecutas antes, los administradores quedan fuera del panel.
--
-- Qué hace: is_admin() pasa a exigir que la sesión sea "aal2" (contraseña + código).
-- Para deshacerlo, vuelve a ejecutar la función is_admin() del archivo schema.sql.
-- También conviene crear el secreto REQUIRE_ADMIN_MFA=true en las funciones de servidor.
-- =====================================================================
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin')
     and coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2';
$$;
