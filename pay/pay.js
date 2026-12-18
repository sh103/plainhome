(function () {
  'use strict';

  /* ==========================================================
     토스페이먼츠 결제 페이지
     - 결제 링크(pay/?q=견적번호&t=비밀코드)로만 들어올 수 있습니다. 관리자 화면 "견적"에서 링크를 복사해 보냅니다.
     - 금액은 결제 승인 서버(Supabase Edge Function "pay")가 견적 표에서 정합니다.
       화면이나 링크의 숫자를 고쳐도 결제 금액은 바뀌지 않습니다.
     - 지금 클라이언트 키는 토스페이먼츠 문서에 공개된 "테스트용" 키입니다. 실제 돈이 오가지 않아요.
       전자결제 계약 후 개발자센터의 클라이언트 키(live_gck_)로 바꾸고,
       Supabase Edge Function Secrets의 TOSS_SECRET_KEY에도 같은 짝의 시크릿 키(live_gsk_)를 넣어야 합니다.
     ========================================================== */
  var TOSS_CLIENT_KEY = 'test_gck_docs_Ovk5rk1EwkEbP0W43n07xlzm';
  var PAY_API = 'https://yajzocyvoposisoxibhn.supabase.co/functions/v1/pay';

  var $ = function (id) { return document.getElementById(id); };
  var form = $('pay-form'), btn = $('pay-btn'), statusEl = $('pay-status');
  var params = new URLSearchParams(location.search);
  var Q = (params.get('q') || '').trim(), T = (params.get('t') || '').trim();
  var quote = null, paid = [], widgets = null, ready = false;

  function won(n) { return (Number(n) || 0).toLocaleString('ko-KR'); }
  function field(name) { return form.elements[name]; }
  function kind() { var r = form.querySelector('input[name="kind"]:checked'); return r ? r.value : ''; }
  function amountFor(k) { return k === '계약금' ? quote.deposit : k === '잔금' ? quote.balance : 0; }

  function api(body) {
    return fetch(PAY_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (res) { return res.json().catch(function () { return { ok: false, message: '서버 응답을 읽지 못했어요.' }; }); });
  }

  function noLink(title, msg) {
    $('pay-loading').hidden = true;
    form.hidden = true;
    if (title) $('nolink-title').textContent = title;
    if (msg) $('nolink-msg').textContent = msg;
    $('pay-nolink').hidden = false;
  }

  function showAmount() {
    var a = quote ? amountFor(kind()) : 0;
    $('amount-view').textContent = won(a);
    var s = document.createElement('small'); s.textContent = '원'; $('amount-view').appendChild(s);
    return a;
  }

  // ---------- 1. 견적 불러오기 ----------
  if (!Q || !T) { noLink(); return; }

  api({ action: 'quote', q: Q, t: T }).then(function (r) {
    if (!r.ok) { noLink('결제 링크를 확인해 주세요', r.message); return; }
    quote = r.quote; paid = r.paid || [];
    if (r.test || TOSS_CLIENT_KEY.indexOf('test_') === 0) $('test-banner').hidden = false;

    if (quote.status === '취소') { noLink('취소된 견적이에요', '이 견적은 취소되었어요. 플레인홈으로 문의해 주세요.'); return; }
    if (quote.expired) { noLink('견적 유효기간이 지났어요', '유효기간(' + quote.valid_until + ')이 지난 견적이에요. 플레인홈으로 연락 주시면 새 링크를 보내 드릴게요.'); return; }

    $('qb-client').textContent = quote.client_name;
    $('qb-title').textContent = quote.title;
    $('qb-no').textContent = quote.quote_no;
    $('qb-total').textContent = won(quote.total) + '원';
    field('name').value = quote.client_name.slice(0, 40);

    var choices = [['계약금', 'kd-deposit', quote.deposit], ['잔금', 'kd-balance', quote.balance]];
    var first = '';
    choices.forEach(function (c) {
      var input = form.querySelector('input[name="kind"][value="' + c[0] + '"]');
      var done = paid.indexOf(c[0]) !== -1;
      $(c[1]).textContent = done ? '결제 완료' : c[2] > 0 ? won(c[2]) + '원' : '없음';
      input.disabled = done || !(c[2] > 0);
      if (!input.disabled && !first) first = c[0];
    });
    // 링크에 kind가 있으면 그것을, 없으면 아직 안 낸 첫 항목을 고름
    var want = params.get('kind');
    var pick = form.querySelector('input[name="kind"][value="' + (want === '잔금' || want === '계약금' ? want : first) + '"]');
    if (pick && pick.disabled) pick = form.querySelector('input[name="kind"][value="' + first + '"]');

    $('pay-loading').hidden = true;
    form.hidden = false;

    if (!first) {
      statusEl.textContent = '이 견적은 모두 결제되었어요. 감사합니다.';
      statusEl.style.color = 'var(--blue-deep)';
      return;
    }
    pick.checked = true;
    startWidget();
  }).catch(function () {
    noLink('결제 정보를 불러오지 못했어요', '인터넷 연결을 확인하고 새로고침해 주세요. 계속 안 되면 010-0482-7315로 연락 주세요.');
  });

  // ---------- 2. 토스 결제 화면 ----------
  function startWidget() {
    showAmount();
    if (typeof window.TossPayments !== 'function') {
      statusEl.textContent = '결제 모듈을 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.';
      return;
    }
    widgets = window.TossPayments(TOSS_CLIENT_KEY).widgets({ customerKey: window.TossPayments.ANONYMOUS });
    widgets.setAmount({ currency: 'KRW', value: amountFor(kind()) })
      .then(function () {
        return Promise.all([
          widgets.renderPaymentMethods({ selector: '#payment-method', variantKey: 'DEFAULT' }),
          widgets.renderAgreement({ selector: '#agreement', variantKey: 'AGREEMENT' })
        ]);
      })
      .then(function () { ready = true; btn.disabled = false; })
      .catch(function (err) {
        statusEl.textContent = '결제 화면을 준비하지 못했습니다. (' + (err && err.message ? err.message : err) + ')';
      });
  }

  form.addEventListener('change', function (e) {
    if (e.target.name !== 'kind') return;
    var a = showAmount();
    if (ready) widgets.setAmount({ currency: 'KRW', value: a });
  });

  function validate() {
    var bad = [];
    form.querySelectorAll('.inq-field').forEach(function (l) { l.classList.remove('invalid'); });
    function mark(name) { field(name).closest('.inq-field').classList.add('invalid'); bad.push(name); }
    if (!field('name').value.trim()) mark('name');
    if (!/^0[0-9]{8,10}$/.test(field('phone').value.replace(/\D/g, ''))) mark('phone');
    var em = field('email').value.trim();
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) mark('email');
    return bad;
  }

  // ---------- 3. 결제하기 ----------
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    statusEl.textContent = '';
    if (!ready || !kind()) return;
    var bad = validate();
    if (bad.length) { statusEl.textContent = '표시된 칸을 확인해 주세요.'; field(bad[0]).focus(); return; }

    var k = kind(), email = field('email').value.trim();
    btn.disabled = true;
    // 서버가 견적 표의 금액으로 주문을 만듦
    api({ action: 'prepare', q: Q, t: T, kind: k,
          payer_name: field('name').value.trim(), payer_phone: field('phone').value, payer_email: email })
      .then(function (r) {
        if (!r.ok) throw { message: r.message, server: true };
        var back = new URLSearchParams({ q: Q, t: T, kind: k }).toString();
        try { sessionStorage.setItem('plainhome-pay', JSON.stringify({ orderId: r.orderId, amount: r.amount })); } catch (err) {}
        return widgets.setAmount({ currency: 'KRW', value: r.amount }).then(function () {
          var req = {
            orderId: r.orderId,
            orderName: r.orderName,
            successUrl: new URL('success.html?' + back, location.href).href,
            failUrl: new URL('fail.html?' + back, location.href).href,
            customerName: field('name').value.trim(),
            customerMobilePhone: field('phone').value.replace(/\D/g, '')
          };
          if (email) req.customerEmail = email;
          return widgets.requestPayment(req);
        });
      })
      .catch(function (err) {
        btn.disabled = false;
        var code = err && err.code;
        statusEl.textContent = code === 'USER_CANCEL' ? '결제를 취소하셨습니다.'
          : err && err.server ? err.message
          : '결제를 진행하지 못했습니다. ' + (err && err.message ? err.message : '');
      });
  });
})();
