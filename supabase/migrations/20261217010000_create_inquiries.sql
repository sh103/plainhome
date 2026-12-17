-- =========================================================
-- 상담 신청 (inquiries)
-- contact.html의 "온라인 상담 신청" 양식으로 들어온 문의를 저장합니다.
-- 로그인하지 않은 사람도 보낼 수 있고(쓰기만 가능), 남의 문의는 아무도 못 봅니다.
-- 대표님은 Supabase → Table Editor → inquiries 에서 확인합니다.
-- =========================================================

create table public.inquiries (
  id               bigint generated always as identity primary key,
  created_at       timestamptz not null default now(),                         -- 접수 시각
  name             text not null check (char_length(name) between 1 and 60),   -- 성함 · 사무소명
  phone            text not null check (phone ~ '^0[0-9]{8,10}$'),            -- 연락처 (숫자만)
  email            text check (email is null or (char_length(email) <= 100 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')), -- 이메일 (선택)
  industry         text not null check (industry in ('법률사무소', '세무 · 회계', '병원 · 의원', '기타 전문직', '기타')), -- 업종
  plan             text check (char_length(plan) <= 60),                       -- 관심 상품 (선택)
  message          text not null check (char_length(message) between 1 and 2000), -- 문의 내용
  privacy_agreed   boolean not null check (privacy_agreed),                     -- 개인정보 수집 동의 (반드시 true)
  customer_id      uuid references public.customers (id) on delete set null,    -- 로그인한 회원이 보냈으면 그 회원
  -- 아래 두 칸은 대표님이 관리용으로 씀 (고객은 못 씀)
  status           text not null default '접수' check (status in ('접수', '연락함', '상담완료', '계약', '보류')),
  memo             text
);

comment on table  public.inquiries is '상담 신청. 누구나 보낼 수 있고, 보낸 내용은 관리자만 봄';
comment on column public.inquiries.status is '진행 상태: 접수 → 연락함 → 상담완료 → 계약 / 보류';
comment on column public.inquiries.memo is '관리자 메모 (고객에게 안 보임)';

create index inquiries_created_at_idx on public.inquiries (created_at desc);
create index inquiries_customer_id_idx on public.inquiries (customer_id);

alter table public.inquiries enable row level security;

-- 누구나 보낼 수 있음. 회원 칸에는 비워 두거나 "자기 자신"만 넣을 수 있음
create policy "누구나 상담 신청 가능"
  on public.inquiries for insert
  to anon, authenticated
  with check (customer_id is null or customer_id = (select auth.uid()));

-- 로그인한 회원은 자기가 보낸 상담 신청만 볼 수 있음 (나중에 '내 상담 내역'용)
create policy "회원은 자기 상담 신청만 조회"
  on public.inquiries for select
  to authenticated
  using (customer_id = (select auth.uid()));

-- 칸별 권한: 상태·메모·접수 시각은 고객이 못 넣음, 고치기·지우기는 아무도 못 함(관리자 화면 제외)
revoke all on public.inquiries from anon, authenticated;
grant insert (name, phone, email, industry, plan, message, privacy_agreed, customer_id)
  on public.inquiries to anon, authenticated;
grant select on public.inquiries to authenticated;
