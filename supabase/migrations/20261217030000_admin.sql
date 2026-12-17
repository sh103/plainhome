-- =========================================================
-- 관리자 (admins) · 회원 관리 기록 (customer_notes)
-- 관리자는 회원이 아닙니다. 회원가입을 하지 않고, customers 표에도 들어가지 않습니다.
-- 관리자 계정은 SQL로만 만들며(app_metadata.role = 'admin'), admins 표에 올라간 계정만
-- 관리자 화면(/admin/)에서 모든 회원·상담 신청·견적·결제를 보고 관리할 수 있습니다.
-- =========================================================

-- 관리자 명단 --------------------------------------------------------
create table public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
comment on table public.admins is '관리자 명단. 여기 있는 로그인 계정만 관리자 권한을 가짐';

alter table public.admins enable row level security;
create policy "관리자는 자기 줄만 확인" on public.admins
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;

-- 관리자인지 확인하는 함수 (API로는 노출되지 않는 private 스키마) ----
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;
revoke execute on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

-- 관리자 계정은 회원 표에 넣지 않음 ------------------------------------
create or replace function public.handle_new_customer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  -- app_metadata는 서버(SQL)에서만 정할 수 있어 회원가입 화면에서 흉내낼 수 없음
  if coalesce(new.raw_app_meta_data ->> 'role', '') = 'admin' then
    return new;
  end if;

  if coalesce((meta ->> 'terms_agreed')::boolean, false) is not true
     or coalesce((meta ->> 'privacy_agreed')::boolean, false) is not true then
    raise exception '필수 약관에 동의해야 가입할 수 있습니다';
  end if;

  insert into public.customers (
    id, email, name, phone, company_name, postcode, address, address_detail,
    terms_agreed_at, privacy_agreed_at, marketing_agreed
  ) values (
    new.id,
    new.email,
    trim(meta ->> 'name'),
    regexp_replace(coalesce(meta ->> 'phone', ''), '[^0-9]', '', 'g'),
    nullif(trim(meta ->> 'company_name'), ''),
    nullif(trim(meta ->> 'postcode'), ''),
    nullif(trim(meta ->> 'address'), ''),
    nullif(trim(meta ->> 'address_detail'), ''),
    now(),
    now(),
    coalesce((meta ->> 'marketing_agreed')::boolean, false)
  );
  return new;
end;
$$;
revoke execute on function public.handle_new_customer() from public, anon, authenticated;

-- 회원 관리 기록 (통화·상담 메모) -------------------------------------
create table public.customer_notes (
  id          bigint generated always as identity primary key,
  customer_id uuid not null references public.customers (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 2000),
  created_at  timestamptz not null default now()
);
comment on table public.customer_notes is '관리자만 보는 회원별 기록 (통화 내용, 요청 사항 등). 회원은 못 봄';
create index customer_notes_customer_id_idx on public.customer_notes (customer_id, created_at desc);

alter table public.customer_notes enable row level security;
create policy "관리자만 회원 기록 조회" on public.customer_notes
  for select to authenticated using ((select private.is_admin()));
create policy "관리자만 회원 기록 작성" on public.customer_notes
  for insert to authenticated with check ((select private.is_admin()));
create policy "관리자만 회원 기록 삭제" on public.customer_notes
  for delete to authenticated using ((select private.is_admin()));
revoke all on public.customer_notes from anon, authenticated;
grant select, delete on public.customer_notes to authenticated;
grant insert (customer_id, body) on public.customer_notes to authenticated;

-- 회원 (customers): 관리자는 전체 조회·연락처 수정 ----------------------
create policy "관리자는 모든 회원 조회" on public.customers
  for select to authenticated using ((select private.is_admin()));
create policy "관리자는 회원 정보 수정" on public.customers
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
-- 수정 가능한 칸은 기존 grant 그대로 (이름·전화·사무소명·주소·마케팅 동의)

-- 상담 신청 (inquiries): 관리자는 전체 조회, 상태·메모 수정, 삭제 --------
create policy "관리자는 모든 상담 신청 조회" on public.inquiries
  for select to authenticated using ((select private.is_admin()));
create policy "관리자는 상담 상태·메모 수정" on public.inquiries
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "관리자는 상담 신청 삭제" on public.inquiries
  for delete to authenticated using ((select private.is_admin()));
grant update (status, memo) on public.inquiries to authenticated;
grant delete on public.inquiries to authenticated;

-- 견적 (quotes): 관리자만 작성·수정·삭제 -------------------------------
create policy "관리자는 모든 견적 조회" on public.quotes
  for select to authenticated using ((select private.is_admin()));
create policy "관리자는 견적 작성" on public.quotes
  for insert to authenticated with check ((select private.is_admin()));
create policy "관리자는 견적 수정" on public.quotes
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "관리자는 견적 삭제" on public.quotes
  for delete to authenticated using ((select private.is_admin()));
grant insert (quote_no, customer_id, inquiry_id, client_name, title, total_amount,
              deposit_amount, status, valid_until, memo) on public.quotes to authenticated;
grant update (customer_id, inquiry_id, client_name, title, total_amount,
              deposit_amount, status, valid_until, memo) on public.quotes to authenticated;
grant delete on public.quotes to authenticated;

-- 결제 (payments): 관리자는 조회만 (기록은 결제 승인 서버만 씀) --------
create policy "관리자는 모든 결제 조회" on public.payments
  for select to authenticated using ((select private.is_admin()));
