-- Persist legacy ticket identity and original JSON payload for lossless compatibility.
alter table public.cc_incidents add column if not exists legacy_id text;
alter table public.cc_incidents add column if not exists legacy_payload jsonb not null default '{}'::jsonb;
create unique index if not exists cc_incidents_legacy_id_uidx on public.cc_incidents(legacy_id) where legacy_id is not null;
comment on column public.cc_incidents.legacy_payload is 'Original legacy complaint record retained for lossless migration and compatibility.';
