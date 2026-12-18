-- =========================================================
-- 결제 승인 서버(Edge Function "pay")를 위한 준비
--  - quotes.pay_token: 결제 링크에 들어가는 추측할 수 없는 코드.
--    견적번호(PH-날짜-01)는 쉽게 짐작되므로, 코드까지 맞아야 견적 내용을 보고 결제할 수 있습니다.
--  - 같은 견적의 계약금/잔금은 한 번만 '완료'될 수 있게 데이터베이스에서도 막습니다.
--  - 결제 기록 쓰기는 지금처럼 서버(service role)만 할 수 있습니다.
-- =========================================================

alter table public.quotes
  add column pay_token text not null default encode(extensions.gen_random_bytes(12), 'hex')
  check (pay_token ~ '^[0-9a-f]{24}$');
comment on column public.quotes.pay_token is '결제 링크용 비밀 코드 (자동 생성). 링크: pay/?q=견적번호&t=코드';

create unique index payments_one_done_per_kind
  on public.payments (quote_id, kind)
  where status = '완료' and kind in ('계약금', '잔금');
