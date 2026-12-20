-- =============================================================================
-- 신동탄간호학원 사이트 관리자 보안 · DB 권한 잠금 SQL (2026-12-20)
--
-- 실행 위치: Supabase 대시보드(wihirzfnqrvytzdnmdcc) > SQL Editor > New query
-- 여러 번 실행해도 안전합니다(정책을 지우고 다시 만듦).
--
-- 적용 내용
--   1) 공개 테이블 8개: SELECT는 누구나(anon), INSERT/UPDATE/DELETE는
--      admin_users 에 등록된 "관리자" 로그인 계정만 허용
--   2) Storage 버킷 9개: 읽기는 누구나, 업로드/수정/삭제는 관리자 계정만 허용
--   3) 공개 사이트 조회수 증가는 increment_view_count() 함수로만 허용
--      (views 값만 1씩 올리고, 다른 컬럼은 건드리지 못함)
--   4) 모든 공개 테이블에서 anon 의 INSERT/UPDATE/DELETE 권한 회수
--
-- 실행 전에 Supabase 대시보드에서 해 둘 일
--   (1) Authentication > Users > Add user 로 관리자 이메일/비밀번호 계정을 만든다.
--   (2) Authentication > Sign In / Providers(Email) 에서
--       "Allow new users to sign up" 을 끈다. (아무나 가입해서 authenticated 가
--       되는 것을 막기 위함. 아래 is_admin() 정책이 있어도 가입은 막아 두는 것이 안전)
--   (3) 이 파일 맨 아래 "관리자 이메일 등록" 의 주석을 풀어 실제 이메일로 실행한다.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 0) 관리자 명단 테이블 + is_admin() 함수
-- -----------------------------------------------------------------------------
create table if not exists public.admin_users (
  email text primary key,
  created_at timestamptz not null default now()
);

-- 이 테이블은 정책을 만들지 않으므로 anon/authenticated 가 REST API로
-- 읽거나 쓸 수 없다. (관리자 확인은 아래 security definer 함수로만 한다)
alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;

-- 지금 로그인한 사용자가 admin_users 에 등록된 관리자인지 확인
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.admin_users a
     where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;


-- -----------------------------------------------------------------------------
-- 1) 공개 테이블 8개 RLS 잠금
--    notices, qa, gallery, jobs, instructors, facilities, popups, site_settings
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
  r record;
  target_tables text[] := array[
    'notices', 'qa', 'gallery', 'jobs',
    'instructors', 'facilities', 'popups', 'site_settings'
  ];
begin
  foreach t in array target_tables loop
    -- 테이블이 없으면 건너뜀
    if not exists (
      select 1 from pg_tables where schemaname = 'public' and tablename = t
    ) then
      raise notice '건너뜀: public.% 테이블이 없습니다', t;
      continue;
    end if;

    execute format('alter table public.%I enable row level security', t);

    -- 예전 정책(anon 전체 쓰기/삭제 정책 포함)을 모두 제거
    for r in
      select policyname from pg_policies
       where schemaname = 'public' and tablename = t
    loop
      execute format('drop policy if exists %I on public.%I', r.policyname, t);
    end loop;

    -- 공개 읽기: 누구나
    execute format(
      'create policy %I on public.%I for select to anon, authenticated using (true)',
      t || ' public read', t
    );

    -- 관리자만 추가/수정/삭제
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.is_admin())',
      t || ' admin insert', t
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())',
      t || ' admin update', t
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.is_admin())',
      t || ' admin delete', t
    );

    -- 테이블 권한도 함께 정리 (RLS 앞단의 이중 보호)
    execute format('revoke insert, update, delete, truncate on public.%I from anon', t);
    execute format('grant select on public.%I to anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- 새 글 id(serial) 생성에 필요한 sequence 권한: 관리자 로그인(authenticated)만
grant usage, select on all sequences in schema public to authenticated;
revoke usage, select on all sequences in schema public from anon;


-- -----------------------------------------------------------------------------
-- 2) Storage 버킷 9개 잠금
--    gallery-images, instructor-images, facility-images, notice-images,
--    notice-attachments, job-images, job-attachments, popup-images, site-assets
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values
  ('gallery-images',      'gallery-images',      true),
  ('instructor-images',   'instructor-images',   true),
  ('facility-images',     'facility-images',     true),
  ('notice-images',       'notice-images',       true),
  ('notice-attachments',  'notice-attachments',  true),
  ('job-images',          'job-images',          true),
  ('job-attachments',     'job-attachments',     true),
  ('popup-images',        'popup-images',        true),
  ('site-assets',         'site-assets',         true)
on conflict (id) do nothing;

-- 이 버킷들에 붙어 있던 예전 정책(anon 쓰기/삭제 포함)을 모두 제거
do $$
declare
  r record;
begin
  for r in
    select policyname
      from pg_policies
     where schemaname = 'storage'
       and tablename = 'objects'
       and (coalesce(qual, '') || ' ' || coalesce(with_check, ''))
           ~ '(gallery-images|instructor-images|facility-images|notice-images|notice-attachments|job-images|job-attachments|popup-images|site-assets)'
  loop
    execute format('drop policy if exists %I on storage.objects', r.policyname);
  end loop;
end $$;

create policy "academy buckets read"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id in (
      'gallery-images', 'instructor-images', 'facility-images',
      'notice-images', 'notice-attachments', 'job-images', 'job-attachments',
      'popup-images', 'site-assets'
    )
  );

create policy "academy buckets insert"
  on storage.objects for insert to authenticated
  with check (
    public.is_admin()
    and bucket_id in (
      'gallery-images', 'instructor-images', 'facility-images',
      'notice-images', 'notice-attachments', 'job-images', 'job-attachments',
      'popup-images', 'site-assets'
    )
  );

create policy "academy buckets update"
  on storage.objects for update to authenticated
  using (
    public.is_admin()
    and bucket_id in (
      'gallery-images', 'instructor-images', 'facility-images',
      'notice-images', 'notice-attachments', 'job-images', 'job-attachments',
      'popup-images', 'site-assets'
    )
  )
  with check (
    public.is_admin()
    and bucket_id in (
      'gallery-images', 'instructor-images', 'facility-images',
      'notice-images', 'notice-attachments', 'job-images', 'job-attachments',
      'popup-images', 'site-assets'
    )
  );

create policy "academy buckets delete"
  on storage.objects for delete to authenticated
  using (
    public.is_admin()
    and bucket_id in (
      'gallery-images', 'instructor-images', 'facility-images',
      'notice-images', 'notice-attachments', 'job-images', 'job-attachments',
      'popup-images', 'site-assets'
    )
  );


-- -----------------------------------------------------------------------------
-- 3) 공개 사이트 조회수 증가 함수
--    anon은 테이블을 직접 UPDATE할 수 없고, 이 함수로 views만 1 올릴 수 있다.
--    (script.js 의 incrementViewCount 가 이 함수를 호출한다)
-- -----------------------------------------------------------------------------
create or replace function public.increment_view_count(p_table text, p_id bigint)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_views integer;
begin
  if p_table not in ('notices', 'gallery', 'jobs') then
    raise exception 'increment_view_count: 허용되지 않은 테이블입니다: %', p_table;
  end if;

  execute format(
    'update public.%I set views = coalesce(views, 0) + 1 where id = $1 returning views',
    p_table
  )
    into v_views
    using p_id;

  return v_views;
end;
$$;

revoke all on function public.increment_view_count(text, bigint) from public;
grant execute on function public.increment_view_count(text, bigint) to anon, authenticated;


-- -----------------------------------------------------------------------------
-- 4) 관리자 이메일 등록  ★아래 주석을 풀고 실제 관리자 이메일로 바꿔 실행하세요★
--    (Supabase Auth > Users 에서 만든 계정의 이메일과 같아야 합니다)
-- -----------------------------------------------------------------------------
-- insert into public.admin_users(email) values ('여기에-관리자-이메일@example.com')
-- on conflict (email) do nothing;

-- 확인용
-- select email from public.admin_users;
