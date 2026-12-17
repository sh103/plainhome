(function () {
  'use strict';

  /* ==========================================================
     토스페이먼츠 설정
     - 지금 키는 토스페이먼츠 문서에 공개된 "테스트용" 키입니다. 실제 돈이 오가지 않아요.
     - 전자결제 계약 후 개발자센터(https://developers.tosspayments.com/my/api-keys)의
       "주문서형, 결제창형 연동 키 > 클라이언트 키"(live_gck_로 시작)로 바꾸면 실제 결제가 됩니다.
     - 실제 결제를 받으려면 success.html의 CONFIRM_ENDPOINT(결제 승인 서버)도 꼭 연결해야 합니다.
     ========================================================== */
  var TOSS_CLIENT_KEY = 'test_gck_docs_Ovk5rk1EwkEbP0W43n07xlzm';
  var IS_TEST = TOSS_CLIENT_KEY.indexOf('test_') === 0;
  var MIN_AMOUNT = 100;

  var form = document.getElementById('pay-form');
  var btn = document.getElementById('pay-btn');
  var statusEl = document.getElementById('pay-status');
  var amountView = document.getElementById('amount-view');
  if (!IS_TEST) document.getElementById('test-banner').hidden = true;

  function num(v) { var n = parseInt(String(v).replace(/[^\d]/g, ''), 10); return isNaN(n) ? 0 : n; }
  function won(n) { return n.toLocaleString('ko-KR'); }
  function field(name) { return form.elements[name]; }
  function type() { return form.querySelector('input[name="type"]:checked').value; }

  // 결제 링크로 들어온 경우 값 미리 채우기: pay/?quote=PH-20261217-01&amount=819500&type=계약금&name=OO법률사무소
  var q = new URLSearchParams(location.search);
  if (q.get('quote')) field('quote').value = q.get('quote').slice(0, 30);
  if (q.get('amount')) field('amount').value = won(num(q.get('amount')));
  if (q.get('name')) field('name').value = q.get('name').slice(0, 40);
  if (q.get('type')) {
    var r = form.querySelector('input[name="type"][value="' + q.get('type').replace(/"/g, '') + '"]');
    if (r) r.checked = true;
  }

  function showAmount() {
    var a = num(field('amount').value);
    amountView.innerHTML = won(a) + '<small>원</small>';
    return a;
  }
  showAmount();

  if (typeof window.TossPayments !== 'function') {
    statusEl.textContent = '결제 모듈을 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.';
    return;
  }

  var widgets = window.TossPayments(TOSS_CLIENT_KEY).widgets({ customerKey: window.TossPayments.ANONYMOUS });
  var ready = false;

  widgets.setAmount({ currency: 'KRW', value: Math.max(showAmount(), 0) })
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

  // 금액을 고치면 결제 화면의 금액도 함께 바뀜
  field('amount').addEventListener('input', function () {
    var a = showAmount();
    if (ready) widgets.setAmount({ currency: 'KRW', value: a });
  });
  field('amount').addEventListener('blur', function () {
    if (this.value.trim()) this.value = won(num(this.value));
  });

  function validate() {
    var bad = [];
    form.querySelectorAll('.inq-field').forEach(function (l) { l.classList.remove('invalid'); });
    function mark(name) { field(name).closest('.inq-field').classList.add('invalid'); bad.push(name); }
    if (!field('quote').value.trim()) mark('quote');
    if (num(field('amount').value) < MIN_AMOUNT) mark('amount');
    if (!field('name').value.trim()) mark('name');
    if (field('phone').value.replace(/\D/g, '').length < 9) mark('phone');
    var em = field('email').value.trim();
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) mark('email');
    return bad;
  }

  // 주문번호: 영문·숫자·-·_ 만, 6~64자 (토스페이먼츠 규칙)
  function makeOrderId(quote) {
    var code = { '계약금': 'D', '잔금': 'B', '기타': 'E' }[type()] || 'E';
    var base = quote.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 30) || 'PH';
    var rand = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    return (base + '-' + code + '-' + rand).slice(0, 64);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    statusEl.textContent = '';
    var bad = validate();
    if (bad.length) {
      statusEl.textContent = bad.indexOf('amount') > -1 && bad.length === 1
        ? '결제 금액을 ' + won(MIN_AMOUNT) + '원 이상으로 입력해 주세요.'
        : '표시된 칸을 확인해 주세요.';
      field(bad[0]).focus();
      return;
    }
    if (!ready) return;

    var quote = field('quote').value.trim();
    var amount = num(field('amount').value);
    var orderId = makeOrderId(quote);
    var back = new URLSearchParams({ quote: quote, type: type() }).toString();

    // 결과 페이지에서 금액이 바뀌지 않았는지 확인하려고 잠시 저장
    try { sessionStorage.setItem('plainhome-pay', JSON.stringify({ orderId: orderId, amount: amount })); } catch (err) {}

    btn.disabled = true;
    widgets.setAmount({ currency: 'KRW', value: amount })
      .then(function () {
        var req = {
          orderId: orderId,
          orderName: '플레인홈 홈페이지 제작 ' + type() + ' (' + quote + ')',
          successUrl: new URL('success.html?' + back, location.href).href,
          failUrl: new URL('fail.html?' + back, location.href).href,
          customerName: field('name').value.trim(),
          customerMobilePhone: field('phone').value.replace(/\D/g, '')
        };
        var em = field('email').value.trim();
        if (em) req.customerEmail = em;
        return widgets.requestPayment(req);
      })
      .catch(function (err) {
        btn.disabled = false;
        var code = err && err.code;
        statusEl.textContent = code === 'USER_CANCEL'
          ? '결제를 취소하셨습니다.'
          : '결제를 진행하지 못했습니다. ' + (err && err.message ? err.message : '');
      });
  });
})();
