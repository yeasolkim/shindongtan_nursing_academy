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
-- 공개 읽기는 누구나, 쓰기는 로그인한 관리자만.
-- (2026-12-20 보안 잠금: anon 쓰기 정책을 제거했습니다. 실제 관리자 계정 제한과
--  Storage 잠금은 supabase_rls_fix.sql 참고)
create policy "site_settings read" on public.site_settings for select to anon, authenticated using (true);
create policy "site_settings insert" on public.site_settings for insert to authenticated with check (true);
create policy "site_settings update" on public.site_settings for update to authenticated using (true) with check (true);
create policy "site_settings delete" on public.site_settings for delete to authenticated using (true);

-- 로고/파비콘 이미지 저장용 공개 버킷
insert into storage.buckets (id, name, public)
values ('site-assets', 'site-assets', true)
on conflict (id) do nothing;

-- 2026-12-20 보안 잠금: 업로드·수정·삭제는 로그인한 관리자만 (예전 anon 허용 정책 제거)
drop policy if exists "site-assets read" on storage.objects;
drop policy if exists "site-assets insert" on storage.objects;
drop policy if exists "site-assets update" on storage.objects;
drop policy if exists "site-assets delete" on storage.objects;
create policy "site-assets read"   on storage.objects for select to anon, authenticated using (bucket_id = 'site-assets');
create policy "site-assets insert" on storage.objects for insert to authenticated with check (bucket_id = 'site-assets');
create policy "site-assets update" on storage.objects for update to authenticated using (bucket_id = 'site-assets');
create policy "site-assets delete" on storage.objects for delete to authenticated using (bucket_id = 'site-assets');
