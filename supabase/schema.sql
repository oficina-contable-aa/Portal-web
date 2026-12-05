-- =====================================================================
-- Portal Oficina Contable A&A · Esquema de base de datos y seguridad (v2)
-- Pégalo completo en Supabase > SQL Editor > New query > Run
-- Se puede ejecutar más de una vez sin problema.
-- =====================================================================

-- 1. TABLAS ------------------------------------------------------------
create table if not exists public.profiles (
  id                  uuid primary key references auth.users(id) on delete cascade,
  role                text not null default 'client' check (role in ('admin','client')),
  email               text,
  company_name        text,
  rif                 text,
  contact_name        text,
  whatsapp            text,
  status              text not null default 'active'
                      check (status in ('active','payment_notice','suspended')),
  archived            boolean not null default false,
  privacy_accepted_at timestamptz,
  created_at          timestamptz not null default now()
);

-- Notas internas de la oficina sobre cada cliente (el cliente NO puede verlas).
create table if not exists public.client_notes (
  client_id  uuid primary key references public.profiles(id) on delete cascade,
  note       text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.documents (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references public.profiles(id) on delete cascade,
  title        text not null,
  category     text not null default 'Otros',
  period_label text,
  file_path    text not null,
  file_name    text,
  size_bytes   bigint,
  uploaded_by  uuid references public.profiles(id),
  created_at   timestamptz not null default now()
);

create table if not exists public.download_logs (
  id            uuid primary key default gen_random_uuid(),
  document_id   uuid references public.documents(id) on delete set null,
  client_id     uuid not null references public.profiles(id) on delete cascade,
  downloaded_at timestamptz not null default now()
);

-- Registro de auditoría: quién cambió o borró qué, y cuándo.
create table if not exists public.audit_log (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid,
  actor_email text,
  action      text not null,
  target_id   uuid,
  target_name text,
  details     jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists documents_client_idx on public.documents(client_id, created_at desc);
create index if not exists logs_client_idx on public.download_logs(client_id, downloaded_at desc);
create index if not exists audit_idx on public.audit_log(created_at desc);

-- 2. FUNCIONES AUXILIARES ---------------------------------------------
-- "security definer" evita que las reglas se llamen a sí mismas en bucle.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;

-- Función mínima para el "keep-alive" (mantener activo el plan gratuito).
create or replace function public.ping()
returns text language sql stable as $$ select 'ok'::text $$;
grant execute on function public.ping() to anon, authenticated;

-- El cliente acepta el aviso de privacidad (solo puede marcar su propia cuenta).
create or replace function public.accept_privacy()
returns void language sql security definer set search_path = public as $$
  update public.profiles set privacy_accepted_at = now()
  where id = (select auth.uid()) and privacy_accepted_at is null;
$$;
revoke all on function public.accept_privacy() from public, anon;
grant execute on function public.accept_privacy() to authenticated;

-- Auditoría automática: cada cambio de estatus queda registrado.
create or replace function public.log_status_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    insert into public.audit_log (actor_id, actor_email, action, target_id, target_name, details)
    values ((select auth.uid()),
            (select email from public.profiles where id = (select auth.uid())),
            'status_change', new.id, new.company_name,
            jsonb_build_object('de', old.status, 'a', new.status));
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_status_audit on public.profiles;
create trigger profiles_status_audit after update on public.profiles
  for each row execute function public.log_status_change();

-- 3. SEGURIDAD A NIVEL DE FILA (RLS) -----------------------------------
alter table public.profiles       enable row level security;
alter table public.client_notes   enable row level security;
alter table public.documents      enable row level security;
alter table public.download_logs  enable row level security;
alter table public.audit_log      enable row level security;

-- profiles: cada quien ve el suyo; el admin ve y edita todos.
-- No hay política de UPDATE para clientes: no pueden cambiar su rol ni su estatus.
drop policy if exists "perfil propio o admin (leer)" on public.profiles;
create policy "perfil propio o admin (leer)" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or public.is_admin());

drop policy if exists "admin edita perfiles" on public.profiles;
create policy "admin edita perfiles" on public.profiles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- client_notes y audit_log: solo administradores.
drop policy if exists "admin gestiona notas" on public.client_notes;
create policy "admin gestiona notas" on public.client_notes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admin lee auditoria" on public.audit_log;
create policy "admin lee auditoria" on public.audit_log
  for select to authenticated using (public.is_admin());

-- documents: el cliente ve solo los suyos; solo el admin escribe.
drop policy if exists "documentos propios o admin (leer)" on public.documents;
create policy "documentos propios o admin (leer)" on public.documents
  for select to authenticated using (client_id = (select auth.uid()) or public.is_admin());

drop policy if exists "admin gestiona documentos" on public.documents;
create policy "admin gestiona documentos" on public.documents
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- download_logs: el cliente ve su historial; el admin ve todo.
-- No hay política de INSERT: solo la función "download-document" (clave de servidor) registra descargas.
drop policy if exists "historial propio o admin (leer)" on public.download_logs;
create policy "historial propio o admin (leer)" on public.download_logs
  for select to authenticated using (client_id = (select auth.uid()) or public.is_admin());

-- 4. ALMACENAMIENTO (archivos PDF/Excel) -------------------------------
insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

-- Solo el admin toca archivos directamente. Los clientes NO tienen acceso directo:
-- descargan a través de la función "download-document", que revisa el estatus.
drop policy if exists "admin gestiona archivos" on storage.objects;
create policy "admin gestiona archivos" on storage.objects
  for all to authenticated
  using (bucket_id = 'documents' and public.is_admin())
  with check (bucket_id = 'documents' and public.is_admin());

-- 5. PRIMER ADMINISTRADOR ----------------------------------------------
-- Después de crear el usuario en Authentication > Users, ejecuta esto
-- (cambia el correo) para convertirlo en administrador:
--
-- insert into public.profiles (id, role, email, company_name)
-- select id, 'admin', email, 'Administración' from auth.users
-- where email = 'correo-del-administrador@ejemplo.com'
-- on conflict (id) do update set role = 'admin';
