-- =========================================================
-- 고객 회원 정보 (customers)
-- 아이디(이메일)·비밀번호는 Supabase 로그인(auth.users)이 관리합니다.
-- 비밀번호는 이 표에 없습니다. (Supabase가 암호화해서 따로 보관)
-- 가입하면 아래 트리거가 이 표에 고객 줄을 자동으로 만듭니다.
-- =========================================================

create table public.customers (
  id                uuid primary key references auth.users (id) on delete cascade,
  email             text not null,                                   -- 1. 아이디(이메일)
  name              text not null check (char_length(name) between 1 and 50),        -- 2. 이름
  phone             text not null check (phone ~ '^0[0-9]{8,10}$'),  -- 3. 전화번호 (숫자만)
  company_name      text check (char_length(company_name) <= 100),   -- 4. 사무소·회사명 (선택)
  postcode          text check (postcode ~ '^[0-9]{5}$'),            -- 5. 우편번호 (선택)
  address           text check (char_length(address) <= 200),        --    주소 (선택)
  address_detail    text check (char_length(address_detail) <= 100), --    상세주소 (선택)
  terms_agreed_at   timestamptz not null,                            -- 6. 이용약관 동의 시각
  privacy_agreed_at timestamptz not null,                            --    개인정보 수집·이용 동의 시각
  marketing_agreed  boolean not null default false,                  -- 7. 마케팅 수신 동의 (선택)
  created_at        timestamptz not null default now(),              -- 8. 가입일
  updated_at        timestamptz not null default now()               -- 9. 수정일 (고칠 때마다 자동 갱신)
);

comment on table  public.customers is '고객 회원 정보. 아이디·비밀번호는 auth.users에 있음';
comment on column public.customers.email is '아이디(이메일). 로그인 이메일이 바뀌면 자동으로 따라 바뀜';
comment on column public.customers.phone is '전화번호, 숫자만 (예: 01012345678)';
comment on column public.customers.created_at is '가입일';
comment on column public.customers.updated_at is '수정일';

-- 수정일 자동 갱신 ------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger customers_set_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

-- 가입 시 고객 줄 자동 생성 ----------------------------------------
-- 회원가입 화면이 signUp(options.data)에 담아 보낸 값을 꺼내 저장합니다.
-- 이름·전화번호·필수 동의가 없으면 가입 자체를 막습니다.
create or replace function public.handle_new_customer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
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

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_customer();

-- 로그인 이메일이 바뀌면 고객 표의 아이디도 맞춰 줌
create or replace function public.sync_customer_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.customers set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.sync_customer_email();

-- 트리거 전용 함수는 바깥에서 직접 부르지 못하게
revoke execute on function public.handle_new_customer() from public, anon, authenticated;
revoke execute on function public.sync_customer_email() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- 보안: 고객은 자기 정보만 보고 고칠 수 있음 -------------------------
alter table public.customers enable row level security;

create policy "고객은 자기 정보만 조회"
  on public.customers for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "고객은 자기 정보만 수정"
  on public.customers for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- 줄 만들기·지우기는 화면에서 못 함 (가입 트리거 / 회원 탈퇴 시 자동 삭제)
-- 고칠 수 있는 칸도 제한: 아이디·동의 시각·가입일은 고객이 못 바꿈
revoke all on public.customers from anon;
revoke insert, update, delete on public.customers from authenticated;
grant select on public.customers to authenticated;
grant update (name, phone, company_name, postcode, address, address_detail, marketing_agreed)
  on public.customers to authenticated;
