// 플레인홈 결제 승인 서버 (Supabase Edge Function "pay")
//
// 결제 페이지(pay/)가 부르는 곳입니다. 하는 일 세 가지:
//   action "quote"   : 결제 링크(견적번호 + 비밀 코드)로 견적 금액 · 결제 여부 알려주기
//   action "prepare" : 결제 직전에 금액을 "견적 표에서" 정하고 주문번호를 만들어 '대기'로 기록
//   action "confirm" : 토스에서 돌아오면 금액을 다시 확인하고, 시크릿 키로 토스에 승인 요청 → '완료' 기록
//
// 금액은 언제나 데이터베이스(quotes)에서 가져옵니다. 결제 링크나 화면의 숫자를 고쳐도 소용없습니다.
//
// 토스 시크릿 키: Supabase → Edge Functions → Secrets 의 TOSS_SECRET_KEY.
//   비어 있으면 토스페이먼츠 문서에 공개된 "테스트용" 키를 씁니다 (실제 돈이 오가지 않음).
//   실제 결제를 받을 때는 live_gsk_ 로 시작하는 키를 TOSS_SECRET_KEY 에 넣고,
//   pay/pay.js 의 클라이언트 키도 같은 짝(live_gck_)으로 바꿔야 합니다.

import { createClient } from "npm:@supabase/supabase-js@2";

const TOSS_DOCS_TEST_SECRET = "test_gsk_docs_OaPz8L5KdmQXkzRz3y47BMw6"; // 토스 문서 공개 테스트 키
const TOSS_SECRET = Deno.env.get("TOSS_SECRET_KEY") || TOSS_DOCS_TEST_SECRET;
const IS_TEST = TOSS_SECRET.startsWith("test_");

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" } });
const fail = (status: number, code: string, message: string) => json({ ok: false, code, message }, status);

const QUOTE_RE = /^[A-Za-z0-9_-]{3,40}$/;
const TOKEN_RE = /^[0-9a-f]{24}$/;
const ORDER_RE = /^[A-Za-z0-9_-]{6,64}$/;
const KINDS = ["계약금", "잔금"] as const;
type Kind = typeof KINDS[number];

type Quote = {
  id: number; quote_no: string; pay_token: string; customer_id: string | null; client_name: string; title: string;
  total_amount: number; deposit_amount: number; balance_amount: number; status: string; valid_until: string | null;
};

function sameText(a: string, b: string) { // 시간 차이로 코드를 알아내지 못하게 끝까지 비교
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function todayKST() { return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); }
function amountOf(q: Quote, kind: Kind) { return kind === "계약금" ? q.deposit_amount : q.balance_amount; }

async function loadQuote(q: unknown, t: unknown): Promise<Quote | null> {
  if (typeof q !== "string" || typeof t !== "string" || !QUOTE_RE.test(q) || !TOKEN_RE.test(t)) return null;
  const { data } = await db.from("quotes")
    .select("id, quote_no, pay_token, customer_id, client_name, title, total_amount, deposit_amount, balance_amount, status, valid_until")
    .eq("quote_no", q).maybeSingle();
  if (!data || !sameText(data.pay_token, t)) return null;
  return data as Quote;
}
async function paidKinds(quoteId: number): Promise<string[]> {
  const { data } = await db.from("payments").select("kind").eq("quote_id", quoteId).eq("status", "완료");
  return (data || []).map((r) => r.kind);
}

// ---------- 견적 조회 ----------
async function quoteInfo(body: Record<string, unknown>) {
  const q = await loadQuote(body.q, body.t);
  if (!q) return fail(404, "QUOTE_NOT_FOUND", "결제 링크가 올바르지 않아요. 받으신 링크를 그대로 열어 주세요.");
  const paid = await paidKinds(q.id);
  return json({
    ok: true, test: IS_TEST,
    quote: {
      quote_no: q.quote_no, client_name: q.client_name, title: q.title,
      total: q.total_amount, deposit: q.deposit_amount, balance: q.balance_amount,
      status: q.status, valid_until: q.valid_until,
      expired: !!q.valid_until && q.valid_until < todayKST(),
    },
    paid,
  });
}

// ---------- 결제 준비 ----------
async function prepare(body: Record<string, unknown>) {
  const q = await loadQuote(body.q, body.t);
  if (!q) return fail(404, "QUOTE_NOT_FOUND", "결제 링크가 올바르지 않아요. 받으신 링크를 그대로 열어 주세요.");
  const kind = body.kind as Kind;
  if (!KINDS.includes(kind)) return fail(400, "BAD_KIND", "결제 구분(계약금/잔금)을 골라 주세요.");
  if (q.status === "취소") return fail(409, "QUOTE_CANCELED", "취소된 견적이에요. 플레인홈으로 문의해 주세요.");
  if (q.valid_until && q.valid_until < todayKST()) return fail(409, "QUOTE_EXPIRED", "견적 유효기간이 지났어요. 플레인홈으로 문의해 주세요.");
  const amount = amountOf(q, kind);
  if (!(amount > 0)) return fail(409, "NOTHING_TO_PAY", kind + "으로 낼 금액이 없어요.");
  if ((await paidKinds(q.id)).includes(kind)) return fail(409, "ALREADY_PAID", "이미 결제된 " + kind + "이에요.");

  const name = String(body.payer_name ?? "").trim();
  const phone = String(body.payer_phone ?? "").replace(/\D/g, "");
  const email = String(body.payer_email ?? "").trim();
  if (!name || name.length > 100) return fail(400, "BAD_NAME", "성함 · 사무소명을 확인해 주세요.");
  if (!/^0[0-9]{8,10}$/.test(phone)) return fail(400, "BAD_PHONE", "연락처를 확인해 주세요.");
  if (email && (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return fail(400, "BAD_EMAIL", "이메일을 확인해 주세요.");

  // 끝내지 않은 예전 시도는 지움 (승인 전이라 돈이 나간 적 없음)
  await db.from("payments").delete().eq("quote_id", q.id).eq("kind", kind).eq("status", "대기");

  const rand = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("");
  const orderId = (q.quote_no + "-" + (kind === "계약금" ? "D" : "B") + "-" + rand).slice(0, 64);
  const { error } = await db.from("payments").insert({
    order_id: orderId, quote_id: q.id, customer_id: q.customer_id, kind, amount, status: "대기",
    payer_name: name, payer_phone: phone, payer_email: email || null,
  });
  if (error) { console.error("prepare insert", error); return fail(500, "DB_ERROR", "결제를 준비하지 못했어요. 잠시 후 다시 시도해 주세요."); }

  return json({ ok: true, orderId, amount, orderName: ("플레인홈 " + q.title + " " + kind + " (" + q.quote_no + ")").slice(0, 100) });
}

// ---------- 결제 승인 ----------
async function confirm(body: Record<string, unknown>) {
  const paymentKey = body.paymentKey, orderId = body.orderId, amount = Number(body.amount);
  if (typeof paymentKey !== "string" || !paymentKey || paymentKey.length > 200 ||
      typeof orderId !== "string" || !ORDER_RE.test(orderId) || !Number.isInteger(amount)) {
    return fail(400, "BAD_REQUEST", "결제 정보가 올바르지 않아요.");
  }
  const { data: row } = await db.from("payments").select("*, quotes(quote_no, status)").eq("order_id", orderId).maybeSingle();
  if (!row) return fail(404, "ORDER_NOT_FOUND", "결제 요청을 찾을 수 없어요. 결제 페이지에서 다시 시도해 주세요.");

  const done = (r: typeof row) => json({
    ok: true, test: IS_TEST, quote_no: r.quotes?.quote_no, kind: r.kind, amount: r.amount,
    method: r.method, approvedAt: r.approved_at, receiptUrl: r.receipt_url,
  });
  if (row.status === "완료") {
    return row.payment_key === paymentKey ? done(row) : fail(409, "ALREADY_PAID", "이미 처리된 결제예요.");
  }
  if (row.status !== "대기") return fail(409, "NOT_PENDING", "이미 끝난 결제 요청이에요. 결제 페이지에서 다시 시도해 주세요.");

  if (amount !== row.amount) { // 금액이 바뀌었으면 토스에 승인 요청하지 않음 → 돈이 나가지 않음
    await db.from("payments").update({ status: "실패", fail_reason: "금액 불일치: 요청 " + amount + " / 견적 " + row.amount }).eq("id", row.id);
    return fail(400, "AMOUNT_MISMATCH", "결제 금액이 견적과 달라 진행하지 않았어요. 결제는 되지 않았습니다.");
  }

  const res = await fetch("https://api.tosspayments.com/v1/payments/confirm", {
    method: "POST",
    headers: {
      Authorization: "Basic " + btoa(TOSS_SECRET + ":"),
      "Content-Type": "application/json",
      "Idempotency-Key": orderId,
    },
    body: JSON.stringify({ paymentKey, orderId, amount }),
  });
  const p = await res.json().catch(() => ({}));

  if (!res.ok) {
    await db.from("payments").update({ status: "실패", fail_reason: (p.code || res.status) + ": " + (p.message || ""), raw: p })
      .eq("id", row.id).eq("status", "대기");
    return fail(400, p.code || "TOSS_ERROR", p.message || "결제 승인에 실패했어요.");
  }
  if (p.totalAmount !== row.amount) console.error("amount differs after approval", orderId, p.totalAmount, row.amount);

  const { data: saved, error } = await db.from("payments").update({
    status: "완료", payment_key: p.paymentKey, method: p.method ?? null,
    approved_at: p.approvedAt ?? new Date().toISOString(), receipt_url: p.receipt?.url ?? null, raw: p,
  }).eq("id", row.id).select("*, quotes(quote_no, status)").single();
  if (error) {
    // 토스 승인은 됐는데 기록 실패: 관리자가 토스 화면에서 확인해야 함
    console.error("CRITICAL: approved but not saved", orderId, p.paymentKey, error);
    return fail(500, "SAVE_FAILED", "결제는 승인됐지만 기록 중 문제가 생겼어요. 플레인홈(010-0482-7315)으로 연락 주세요. 주문번호: " + orderId);
  }

  // 견적 상태 자동 변경: 계약금 → '계약', 잔금 → '완료'
  if (row.kind === "계약금" && ["작성", "발송"].includes(row.quotes?.status)) {
    await db.from("quotes").update({ status: "계약" }).eq("id", row.quote_id);
  } else if (row.kind === "잔금") {
    await db.from("quotes").update({ status: "완료" }).eq("id", row.quote_id);
  }
  return done(saved);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail(405, "METHOD", "POST only");
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return fail(400, "BAD_JSON", "잘못된 요청이에요."); }
  try {
    if (body.action === "quote") return await quoteInfo(body);
    if (body.action === "prepare") return await prepare(body);
    if (body.action === "confirm") return await confirm(body);
    return fail(400, "BAD_ACTION", "잘못된 요청이에요.");
  } catch (e) {
    console.error(e);
    return fail(500, "SERVER_ERROR", "잠시 문제가 생겼어요. 잠시 후 다시 시도해 주세요.");
  }
});
