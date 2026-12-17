-- =========================================================
-- 견적 (quotes) · 결제 (payments)
-- 온라인 결제(pay/)를 실제로 받을 때 필요한 표입니다.
--  - quotes  : 대표님이 만든 견적서. 견적번호별 금액이 여기 있어야
--              "결제 링크의 금액을 고객이 고쳤는지" 서버가 확인할 수 있습니다.
--  - payments: 토스페이먼츠 결제 기록 (계약금 · 잔금)
-- 두 표 모두 고객이 직접 쓰거나 고칠 수 없습니다.
-- 견적은 대표님이 Table Editor에서, 결제 기록은 결제 승인 서버(나중에 만들 예정)가 씁니다.
-- 회원은 자기 것만 볼 수 있습니다. 결제 기록은 법(전자상거래법)상 5년 보관이라
-- 회원이 탈퇴해도 지워지지 않고 회원 연결만 끊깁니다.
-- =========================================================

-- 견적 --------------------------------------------------------------
create table public.quotes (
  id              bigint generated always as identity primary key,
  quote_no        text not null unique check (quote_no ~ '^[A-Za-z0-9_-]{3,40}$'), -- 견적번호 (예: PH-20261217-01)
  customer_id     uuid references public.customers (id) on delete set null,       -- 회원이면 연결
  inquiry_id      bigint references public.inquiries (id) on delete set null,      -- 어느 상담 신청에서 나왔는지
  client_name     text not null check (char_length(client_name) between 1 and 100), -- 받는 분 (사무소명)
  title           text not null default '홈페이지 제작' check (char_length(title) <= 100), -- 건명
  total_amount    integer not null check (total_amount > 0),                       -- 합계 (부가세 포함, 원)
  deposit_amount  integer not null default 0 check (deposit_amount >= 0),           -- 계약금 (원)
  balance_amount  integer generated always as (total_amount - deposit_amount) stored, -- 잔금 (자동 계산)
  status          text not null default '작성' check (status in ('작성', '발송', '계약', '완료', '취소')),
  valid_until     date,                                                             -- 유효기간
  memo            text,                                                             -- 관리자 메모
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (deposit_amount <= total_amount)
);

comment on table  public.quotes is '견적서. 결제 금액 확인의 기준';
comment on column public.quotes.status is '작성 → 발송 → 계약 → 완료 / 취소';
comment on column public.quotes.balance_amount is '잔금 = 합계 - 계약금 (자동)';

create index quotes_customer_id_idx on public.quotes (customer_id);
create index quotes_inquiry_id_idx on public.quotes (inquiry_id);

create trigger quotes_set_updated_at
  before update on public.quotes
  for each row execute function public.set_updated_at();

-- 결제 --------------------------------------------------------------
create table public.payments (
  id              bigint generated always as identity primary key,
  created_at      timestamptz not null default now(),
  order_id        text not null unique check (order_id ~ '^[A-Za-z0-9_-]{6,64}$'),  -- 토스 주문번호
  quote_id        bigint references public.quotes (id) on delete restrict,          -- 어느 견적의 결제인지
  customer_id     uuid references public.customers (id) on delete set null,
  kind            text not null check (kind in ('계약금', '잔금', '기타')),
  amount          integer not null check (amount > 0),                             -- 결제 금액 (원)
  status          text not null default '대기' check (status in ('대기', '완료', '실패', '취소', '환불')),
  payment_key     text unique,                                                      -- 토스 결제 키
  method          text,                                                             -- 결제 수단 (카드, 계좌이체 등)
  payer_name      text check (char_length(payer_name) <= 100),
  payer_phone     text check (payer_phone ~ '^0[0-9]{8,10}$'),
  payer_email     text check (char_length(payer_email) <= 100),
  approved_at     timestamptz,                                                      -- 결제 승인 시각
  receipt_url     text,                                                             -- 영수증 주소
  fail_reason     text,
  raw             jsonb                                                             -- 토스 응답 원본 (기록용)
);

comment on table  public.payments is '토스페이먼츠 결제 기록. 결제 승인 서버만 씀. 5년 보관';
comment on column public.payments.status is '대기 → 완료 / 실패 / 취소 / 환불';

create index payments_quote_id_idx on public.payments (quote_id);
create index payments_customer_id_idx on public.payments (customer_id);
create index payments_created_at_idx on public.payments (created_at desc);

-- 보안 --------------------------------------------------------------
alter table public.quotes enable row level security;
alter table public.payments enable row level security;

create policy "회원은 자기 견적만 조회"
  on public.quotes for select
  to authenticated
  using (customer_id = (select auth.uid()));

create policy "회원은 자기 결제만 조회"
  on public.payments for select
  to authenticated
  using (customer_id = (select auth.uid()));

-- 방문자는 아무것도 못 함, 회원은 보기만 (자기 것만). 쓰기는 관리자·서버만.
revoke all on public.quotes from anon, authenticated;
revoke all on public.payments from anon, authenticated;
grant select on public.quotes to authenticated;
grant select on public.payments to authenticated;
