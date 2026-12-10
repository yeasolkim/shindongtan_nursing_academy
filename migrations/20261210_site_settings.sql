-- 사이트 설정(로고·파비콘) 저장소 (2026-12-10)
-- site_settings: key/value 형태. 현재 키: logo_url, favicon_url, logo_path, favicon_path
create table if not exists public.site_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

drop policy if exists "site_settings read" on public.site_settings;
drop policy if exists "site_settings write" on public.site_settings;
create policy "site_settings read" on public.site_settings for select to anon, authenticated using (true);
create policy "site_settings write" on public.site_settings for all to anon, authenticated using (true) with check (true);

-- 로고/파비콘 이미지 저장용 공개 버킷
insert into storage.buckets (id, name, public)
values ('site-assets', 'site-assets', true)
on conflict (id) do nothing;

drop policy if exists "site-assets read" on storage.objects;
drop policy if exists "site-assets insert" on storage.objects;
drop policy if exists "site-assets update" on storage.objects;
drop policy if exists "site-assets delete" on storage.objects;
create policy "site-assets read"   on storage.objects for select to anon, authenticated using (bucket_id = 'site-assets');
create policy "site-assets insert" on storage.objects for insert to anon, authenticated with check (bucket_id = 'site-assets');
create policy "site-assets update" on storage.objects for update to anon, authenticated using (bucket_id = 'site-assets');
create policy "site-assets delete" on storage.objects for delete to anon, authenticated using (bucket_id = 'site-assets');
