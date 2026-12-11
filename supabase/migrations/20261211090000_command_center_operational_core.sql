-- GPS-CC Command Center operational core. Applied to Supabase project uopfnvtgnrhqwvvmpyyi.
create or replace function public.cc_has_role(allowed_roles text[])
returns boolean language sql stable security definer set search_path=public,auth as $$
 select exists(select 1 from public.profiles p where p.id=auth.uid()
 and lower(trim(coalesce(p.role,'')))=any(select lower(trim(x)) from unnest(allowed_roles) x));
$$;
revoke all on function public.cc_has_role(text[]) from public;
grant execute on function public.cc_has_role(text[]) to authenticated;

create table if not exists public.cc_incidents (
 id uuid primary key default gen_random_uuid(), ticket_number text not null unique,
 reporter_user_id uuid references auth.users(id) on delete set null, reporter_name text not null,
 reporter_phone text, title text not null, description text not null, category text not null default 'UMUM',
 department text not null default 'SEKRETARIAT', upt_code text,
 priority text not null default 'NORMAL' check(priority in ('RENDAH','NORMAL','TINGGI','KRITIS')),
 status text not null default 'PENDING' check(status in ('PENDING','VERIFIKASI','DIDISPOSISIKAN','DIPROSES','SELESAI','DITOLAK')),
 address text not null, district text, latitude double precision check(latitude is null or latitude between -90 and 90),
 longitude double precision check(longitude is null or longitude between -180 and 180),
 assigned_to uuid references auth.users(id) on delete set null, source text not null default 'WEB',
 due_at timestamptz, resolved_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists cc_incidents_status_created_idx on public.cc_incidents(status,created_at desc);
create index if not exists cc_incidents_department_idx on public.cc_incidents(department,status);
create table if not exists public.cc_incident_messages (
 id uuid primary key default gen_random_uuid(), incident_id uuid not null references public.cc_incidents(id) on delete cascade,
 sender_user_id uuid references auth.users(id) on delete set null, sender_name text not null, sender_role text not null,
 audience text not null default 'INTERNAL' check(audience in ('INTERNAL','REPORTER','ALL')),
 message_type text not null default 'MESSAGE' check(message_type in ('MESSAGE','DISPOSITION','STATUS','SYSTEM')),
 body text not null, attachments jsonb not null default '[]'::jsonb, created_at timestamptz not null default now()
);
create index if not exists cc_incident_messages_timeline_idx on public.cc_incident_messages(incident_id,created_at);
create table if not exists public.cc_incident_assignments (
 id uuid primary key default gen_random_uuid(), incident_id uuid not null references public.cc_incidents(id) on delete cascade,
 assigned_by uuid references auth.users(id) on delete set null, assigned_to uuid references auth.users(id) on delete set null,
 department text not null, upt_code text, instruction text not null, due_at timestamptz,
 status text not null default 'OPEN' check(status in ('OPEN','ACCEPTED','IN_PROGRESS','COMPLETED','CANCELLED')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.cc_infrastructure_assets (
 id uuid primary key default gen_random_uuid(), asset_code text unique, asset_type text not null, name text not null,
 description text, address text, district text, latitude double precision not null check(latitude between -90 and 90),
 longitude double precision not null check(longitude between -180 and 180),
 condition text not null default 'UNKNOWN' check(condition in ('GOOD','WARNING','DAMAGED','CRITICAL','UNKNOWN')),
 source text not null default 'MANUAL', source_id text, properties jsonb not null default '{}'::jsonb,
 observed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.cc_cctv_cameras (
 id uuid primary key default gen_random_uuid(), external_id text unique, name text not null, provider text not null default 'DISHUB',
 stream_type text check(stream_type in ('HLS','RTSP','DASH','MJPEG','UNKNOWN')), stream_url text, playback_url text,
 address text, district text, latitude double precision check(latitude is null or latitude between -90 and 90),
 longitude double precision check(longitude is null or longitude between -180 and 180),
 status text not null default 'UNKNOWN' check(status in ('ONLINE','OFFLINE','DEGRADED','UNKNOWN')),
 last_seen_at timestamptz, last_checked_at timestamptz, metadata jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.cc_server_heartbeats (
 id bigserial primary key, service_name text not null, environment text not null default 'production',
 status text not null check(status in ('ONLINE','DEGRADED','OFFLINE','UNKNOWN')), latency_ms integer,
 cpu_percent numeric(5,2), memory_percent numeric(5,2), disk_percent numeric(5,2), uptime_seconds bigint,
 details jsonb not null default '{}'::jsonb, observed_at timestamptz not null default now()
);
create index if not exists cc_server_heartbeats_service_time_idx on public.cc_server_heartbeats(service_name,observed_at desc);
create table if not exists public.cc_integrations (
 id uuid primary key default gen_random_uuid(), provider text not null, integration_key text not null unique,
 display_name text not null, status text not null default 'NOT_CONFIGURED'
 check(status in ('CONNECTED','DEGRADED','DISCONNECTED','NOT_CONFIGURED')),
 endpoint_url text, last_success_at timestamptz, last_error text, config jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default now()
);
create table if not exists public.cc_audit_events (
 id bigserial primary key, actor_user_id uuid references auth.users(id) on delete set null, actor_name text,
 action text not null, entity_type text not null, entity_id text, before_data jsonb, after_data jsonb,
 created_at timestamptz not null default now()
);
alter table public.cc_incidents enable row level security;
alter table public.cc_incident_messages enable row level security;
alter table public.cc_incident_assignments enable row level security;
alter table public.cc_infrastructure_assets enable row level security;
alter table public.cc_cctv_cameras enable row level security;
alter table public.cc_server_heartbeats enable row level security;
alter table public.cc_integrations enable row level security;
alter table public.cc_audit_events enable row level security;
drop policy if exists cc_incidents_read on public.cc_incidents;
create policy cc_incidents_read on public.cc_incidents for select to authenticated using(true);
drop policy if exists cc_incidents_insert on public.cc_incidents;
create policy cc_incidents_insert on public.cc_incidents for insert to authenticated with check(public.cc_has_role(array['super_admin','admin','kepala_dinas','sekretaris_dinas','operator','bidang','upt']));
drop policy if exists cc_incidents_update on public.cc_incidents;
create policy cc_incidents_update on public.cc_incidents for update to authenticated using(public.cc_has_role(array['super_admin','admin','kepala_dinas','sekretaris_dinas','operator','bidang','upt'])) with check(public.cc_has_role(array['super_admin','admin','kepala_dinas','sekretaris_dinas','operator','bidang','upt']));
drop policy if exists cc_messages_read on public.cc_incident_messages;
create policy cc_messages_read on public.cc_incident_messages for select to authenticated using(true);
drop policy if exists cc_messages_insert on public.cc_incident_messages;
create policy cc_messages_insert on public.cc_incident_messages for insert to authenticated with check(sender_user_id=auth.uid() and public.cc_has_role(array['super_admin','admin','kepala_dinas','sekretaris_dinas','operator','bidang','upt']));
drop policy if exists cc_assignments_read on public.cc_incident_assignments;
create policy cc_assignments_read on public.cc_incident_assignments for select to authenticated using(true);
drop policy if exists cc_assignments_manage on public.cc_incident_assignments;
create policy cc_assignments_manage on public.cc_incident_assignments for all to authenticated using(public.cc_has_role(array['super_admin','admin','kepala_dinas','sekretaris_dinas','operator','bidang','upt'])) with check(public.cc_has_role(array['super_admin','admin','kepala_dinas','sekretaris_dinas','operator','bidang','upt']));
drop policy if exists cc_assets_read on public.cc_infrastructure_assets;
create policy cc_assets_read on public.cc_infrastructure_assets for select to authenticated using(true);
drop policy if exists cc_assets_manage on public.cc_infrastructure_assets;
create policy cc_assets_manage on public.cc_infrastructure_assets for all to authenticated using(public.cc_has_role(array['super_admin','admin','operator'])) with check(public.cc_has_role(array['super_admin','admin','operator']));
drop policy if exists cc_cctv_read on public.cc_cctv_cameras;
create policy cc_cctv_read on public.cc_cctv_cameras for select to authenticated using(true);
drop policy if exists cc_cctv_manage on public.cc_cctv_cameras;
create policy cc_cctv_manage on public.cc_cctv_cameras for all to authenticated using(public.cc_has_role(array['super_admin','admin','operator'])) with check(public.cc_has_role(array['super_admin','admin','operator']));
drop policy if exists cc_heartbeats_read on public.cc_server_heartbeats;
create policy cc_heartbeats_read on public.cc_server_heartbeats for select to authenticated using(true);
drop policy if exists cc_integrations_read on public.cc_integrations;
create policy cc_integrations_read on public.cc_integrations for select to authenticated using(true);
drop policy if exists cc_integrations_manage on public.cc_integrations;
create policy cc_integrations_manage on public.cc_integrations for all to authenticated using(public.cc_has_role(array['super_admin','admin'])) with check(public.cc_has_role(array['super_admin','admin']));
drop policy if exists cc_audit_read on public.cc_audit_events;
create policy cc_audit_read on public.cc_audit_events for select to authenticated using(public.cc_has_role(array['super_admin','admin','kepala_dinas','sekretaris_dinas']));
drop policy if exists cc_audit_insert on public.cc_audit_events;
create policy cc_audit_insert on public.cc_audit_events for insert to authenticated with check(actor_user_id=auth.uid() and public.cc_has_role(array['super_admin','admin','kepala_dinas','sekretaris_dinas','operator','bidang','upt']));
insert into public.cc_integrations(provider,integration_key,display_name,status)
values('DISHUB','dishub_cctv','CCTV Dishub Kabupaten Garut','NOT_CONFIGURED')
on conflict(integration_key) do nothing;
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  alter publication supabase_realtime add table public.cc_incidents;
  alter publication supabase_realtime add table public.cc_incident_messages;
  alter publication supabase_realtime add table public.cc_incident_assignments;
  alter publication supabase_realtime add table public.cc_infrastructure_assets;
  alter publication supabase_realtime add table public.cc_cctv_cameras;
  alter publication supabase_realtime add table public.cc_server_heartbeats;
 end if;
exception when duplicate_object then null; end $$;
