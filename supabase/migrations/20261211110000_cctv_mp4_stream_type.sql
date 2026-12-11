-- Extend CCTV stream_type & status constraints for MP4 (Shinobi live MP4) and seed Garut Suci feed
alter table public.cc_cctv_cameras drop constraint if exists cc_cctv_cameras_stream_type_check;
alter table public.cc_cctv_cameras
  add constraint cc_cctv_cameras_stream_type_check
  check (stream_type in ('HLS', 'MP4', 'RTSP', 'DASH', 'MJPEG', 'SNAPSHOT', 'UNKNOWN'));

alter table public.cc_cctv_cameras drop constraint if exists cc_cctv_cameras_status_check;
alter table public.cc_cctv_cameras
  add constraint cc_cctv_cameras_status_check
  check (status in ('ONLINE', 'OFFLINE', 'DEGRADED', 'MAINTENANCE', 'UNKNOWN'));

insert into public.cc_cctv_cameras (
  external_id,
  name,
  provider,
  stream_type,
  playback_url,
  address,
  district,
  status,
  last_checked_at,
  last_seen_at,
  metadata
)
values (
  'shinobi-garut-suci',
  'CCTV Simpang Suci (Shinobi Garut)',
  'DISKOMINFO',
  'MP4',
  'https://shinobi.garutkab.go.id/DiDBfpnNM5aXISsEM5ZD4nrdEC8tav/mp4/garut/suci/s.mp4',
  'Kawasan Suci / Jl. Raya Garut-Wanaraja',
  'Karangpawitan',
  'ONLINE',
  now(),
  now(),
  '{"source":"shinobi.garutkab.go.id","format":"mp4"}'::jsonb
)
on conflict (external_id) do nothing;
