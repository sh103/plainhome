/* 회원 기능: 회원가입 · 로그인 · 내 정보 (Supabase)
 *
 * 아래 두 값은 "공개용" 값이라 홈페이지에 넣어도 안전합니다.
 * 누가 어떤 정보를 볼 수 있는지는 Supabase 쪽 규칙(RLS)이 막고 있습니다.
 * (절대 넣으면 안 되는 것: service_role 키, secret 키)
 */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://yajzocyvoposisoxibhn.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_fW7Pn42yusb_WpBIOtmEmw_-Z0FvfW_';

  // 이 폴더 주소 (메일 속 링크가 돌아올 곳). Supabase의 Redirect URLs에 등록돼 있어야 합니다.
  var BASE = new URL('.', location.href).href;

  var body = document.body.classList;
  var root = document.querySelector('[data-auth]');
  if (!root) return;

  if (!window.supabase || !window.supabase.createClient) {
    showStatus(root.querySelector('.inq-status'), '로그인 기능을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.', 'err');
    return;
  }
  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  /* ---------- 공통 도우미 ---------- */
  function $(sel, el) { return (el || document).querySelector(sel); }
  function digits(s) { return String(s || '').replace(/[^0-9]/g, ''); }
  function showStatus(el, msg, type) {
    if (!el) return;
    el.textContent = msg;
    el.className = 'inq-status' + (type ? ' ' + type : '');
  }
  function mark(el, bad) {
    var wrap = el.closest('.inq-field') || el.closest('.inq-consent') || el.closest('.consent-box');
    if (wrap) wrap.classList.toggle('invalid', !!bad);
    return bad;
  }
  function clearOnInput(form) {
    form.addEventListener('input', function (e) {
      var wrap = e.target.closest('.inq-field') || e.target.closest('.consent-box');
      if (wrap) wrap.classList.remove('invalid');
    });
  }
  function busy(btn, on, label) {
    btn.disabled = on;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = label || '잠시만요…'; }
    else if (btn.dataset.label) btn.textContent = btn.dataset.label;
  }
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  function passwordOk(p) { return p.length >= 8 && /[A-Za-z]/.test(p) && /[0-9]/.test(p); }
  function phoneOk(p) { return /^0[0-9]{8,10}$/.test(digits(p)); }

  // Supabase 오류를 알아듣기 쉬운 말로
  function friendly(err) {
    var m = (err && (err.message || err.error_description || String(err))) || '';
    if (/Invalid login credentials/i.test(m)) return '이메일 또는 비밀번호가 맞지 않아요.';
    if (/Email not confirmed/i.test(m)) return '아직 메일 인증을 하지 않으셨어요. 가입할 때 받은 메일의 버튼을 눌러 주세요.';
    if (/already registered|already exists/i.test(m)) return '이미 가입된 이메일이에요. 로그인하거나 비밀번호 찾기를 이용해 주세요.';
    if (/rate limit|too many|after \d+ seconds/i.test(m)) return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.';
    if (/Password should be|weak password/i.test(m)) return '비밀번호가 너무 쉬워요. 영문과 숫자를 섞어 8자 이상으로 정해 주세요.';
    if (/same.*password|different from the old/i.test(m)) return '지금 쓰는 비밀번호와 다른 비밀번호로 정해 주세요.';
    if (/Database error saving new user/i.test(m)) return '입력한 내용에 맞지 않는 값이 있어요. 이름·전화번호·필수 동의를 확인해 주세요.';
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.';
    return '문제가 생겼어요. 잠시 후 다시 시도해 주세요. (' + m + ')';
  }

  // 메일 링크가 만료됐을 때 주소창에 붙어 오는 오류
  function linkError() {
    var h = new URLSearchParams(location.hash.slice(1));
    var q = new URLSearchParams(location.search);
    var code = h.get('error_code') || q.get('error_code');
    if (!code) return '';
    return code === 'otp_expired'
      ? '메일의 링크가 만료됐어요. 다시 시도해 주세요.'
      : '링크를 확인하지 못했어요. 다시 시도해 주세요.';
  }

  /* ---------- 회원가입 ---------- */
  if (body.contains('page-signup')) {
    var form = $('#signup-form');
    var status = $('.inq-status', form);
    var btn = $('.inq-submit', form);
    clearOnInput(form);

    // 로그인돼 있으면 내 정보로
    sb.auth.getSession().then(function (r) { if (r.data.session) location.replace('mypage.html'); });

    // 전체 동의
    var all = form.elements.agree_all;
    var each = [form.elements.terms, form.elements.privacy, form.elements.marketing];
    all.addEventListener('change', function () {
      each.forEach(function (c) { c.checked = all.checked; });
      $('.consent-box', form).classList.remove('invalid');
    });
    each.forEach(function (c) {
      c.addEventListener('change', function () { all.checked = each.every(function (x) { return x.checked; }); });
    });

    // 주소 검색 (카카오 우편번호 서비스, 무료·키 필요 없음)
    $('#addr-search').addEventListener('click', function () {
      if (!window.daum || !window.daum.Postcode) {
        showStatus(status, '주소 검색을 불러오지 못했어요. 주소를 직접 적어 주셔도 됩니다.', 'info');
        return;
      }
      new window.daum.Postcode({
        oncomplete: function (d) {
          form.elements.postcode.value = d.zonecode;
          form.elements.address.value = d.roadAddress || d.jibunAddress;
          form.elements.address_detail.focus();
        }
      }).open();
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = form.elements;
      var first = null;
      function check(el, bad) { if (mark(el, bad) && !first) first = el; }
      check(f.email, !EMAIL_RE.test(f.email.value.trim()));
      check(f.password, !passwordOk(f.password.value));
      check(f.password2, !f.password2.value || f.password2.value !== f.password.value);
      check(f.name, !f.name.value.trim());
      check(f.phone, !phoneOk(f.phone.value));
      check(f.postcode, f.postcode.value.trim() !== '' && !/^[0-9]{5}$/.test(f.postcode.value.trim()));
      var consentBad = !f.terms.checked || !f.privacy.checked;
      if (consentBad) { $('.consent-box', form).classList.add('invalid'); if (!first) first = f.terms; }

      if (first) {
        var msg = '빨간색으로 표시된 칸을 확인해 주세요.';
        if (first === f.password) msg = '비밀번호는 영문과 숫자를 섞어 8자 이상으로 정해 주세요.';
        else if (first === f.password2) msg = '비밀번호 확인이 위와 같지 않아요.';
        else if (first === f.phone) msg = '전화번호를 확인해 주세요. (예: 010-1234-5678)';
        else if (first === f.terms) msg = '필수 약관에 동의해 주세요.';
        showStatus(status, msg, 'err');
        first.focus();
        return;
      }

      busy(btn, true, '가입하는 중…');
      showStatus(status, '');
      var email = f.email.value.trim();
      sb.auth.signUp({
        email: email,
        password: f.password.value,
        options: {
          emailRedirectTo: BASE + 'login.html',
          data: {
            name: f.name.value.trim(),
            phone: digits(f.phone.value),
            company_name: f.company_name.value.trim(),
            postcode: f.postcode.value.trim(),
            address: f.address.value.trim(),
            address_detail: f.address_detail.value.trim(),
            terms_agreed: f.terms.checked,
            privacy_agreed: f.privacy.checked,
            marketing_agreed: f.marketing.checked
          }
        }
      }).then(function (r) {
        busy(btn, false);
        if (r.error) { showStatus(status, friendly(r.error), 'err'); return; }
        var u = r.data.user;
        if (u && Array.isArray(u.identities) && u.identities.length === 0) {
          showStatus(status, friendly({ message: 'already registered' }), 'err');
          return;
        }
        if (r.data.session) { location.replace('mypage.html?welcome=1'); return; }
        // 메일 인증이 필요한 경우
        $('#signup-email').textContent = email;
        form.hidden = true;
        $('#signup-done').hidden = false;
        window.scrollTo(0, 0);
      }).catch(function (err) { busy(btn, false); showStatus(status, friendly(err), 'err'); });
    });
  }

  /* ---------- 로그인 ---------- */
  if (body.contains('page-login')) {
    var lform = $('#login-form');
    var lstatus = $('.inq-status', lform);
    var lbtn = $('.inq-submit', lform);
    var resend = $('#resend-btn');
    var next = new URLSearchParams(location.search).get('next');
    if (!/^[a-z-]+\.html$/.test(next || '')) next = 'mypage.html';
    clearOnInput(lform);

    var le = linkError();
    if (le) showStatus(lstatus, le, 'err');

    // 이미 로그인돼 있거나, 메일 인증 링크로 막 돌아온 경우
    sb.auth.getSession().then(function (r) { if (r.data.session) location.replace(next); });
    sb.auth.onAuthStateChange(function (event, session) {
      if (event === 'SIGNED_IN' && session) location.replace(next);
    });

    lform.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = lform.elements.email.value.trim();
      var pw = lform.elements.password.value;
      var bad = mark(lform.elements.email, !EMAIL_RE.test(email));
      bad = mark(lform.elements.password, !pw) || bad;
      if (bad) { showStatus(lstatus, '이메일과 비밀번호를 입력해 주세요.', 'err'); return; }
      busy(lbtn, true, '로그인하는 중…');
      resend.hidden = true;
      sb.auth.signInWithPassword({ email: email, password: pw }).then(function (r) {
        busy(lbtn, false);
        if (r.error) {
          showStatus(lstatus, friendly(r.error), 'err');
          if (/Email not confirmed/i.test(r.error.message)) resend.hidden = false;
          return;
        }
        location.replace(next);
      }).catch(function (err) { busy(lbtn, false); showStatus(lstatus, friendly(err), 'err'); });
    });

    resend.addEventListener('click', function () {
      var email = lform.elements.email.value.trim();
      busy(resend, true, '보내는 중…');
      sb.auth.resend({ type: 'signup', email: email, options: { emailRedirectTo: BASE + 'login.html' } }).then(function (r) {
        busy(resend, false);
        showStatus(lstatus, r.error ? friendly(r.error) : '인증 메일을 다시 보냈어요. 메일함(스팸함 포함)을 확인해 주세요.', r.error ? 'err' : 'ok');
      });
    });

    // 비밀번호 찾기
    var rform = $('#reset-form');
    var rstatus = $('.inq-status', rform);
    $('#show-reset').addEventListener('click', function () {
      rform.hidden = !rform.hidden;
      if (!rform.hidden) {
        rform.elements.email.value = lform.elements.email.value;
        rform.elements.email.focus();
      }
    });
    clearOnInput(rform);
    rform.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = rform.elements.email.value.trim();
      if (mark(rform.elements.email, !EMAIL_RE.test(email))) { showStatus(rstatus, '가입한 이메일을 입력해 주세요.', 'err'); return; }
      var b = $('button[type=submit]', rform);
      busy(b, true, '보내는 중…');
      sb.auth.resetPasswordForEmail(email, { redirectTo: BASE + 'mypage.html?reset=1' }).then(function (r) {
        busy(b, false);
        // 가입 여부를 알려 주지 않도록 결과는 같은 문장으로
        showStatus(rstatus, r.error ? friendly(r.error) : '가입된 이메일이면 비밀번호를 다시 정하는 메일이 갑니다. 메일함(스팸함 포함)을 확인해 주세요.', r.error ? 'err' : 'ok');
      });
    });
  }

  /* ---------- 내 정보 ---------- */
  if (body.contains('page-mypage')) {
    var mform = $('#profile-form');
    var mstatus = $('.inq-status', mform);
    var mbtn = $('.inq-submit', mform);
    var pform = $('#password-form');
    var pstatus = $('.inq-status', pform);
    var me = null;
    var FIELDS = ['name', 'phone', 'company_name', 'postcode', 'address', 'address_detail'];
    clearOnInput(mform);
    clearOnInput(pform);

    var params = new URLSearchParams(location.search);
    var recovering = params.has('reset');

    sb.auth.onAuthStateChange(function (event) {
      if (event === 'PASSWORD_RECOVERY') { recovering = true; focusPassword(); }
      if (event === 'SIGNED_OUT') location.replace('login.html');
    });

    function focusPassword() {
      showStatus(pstatus, '새 비밀번호를 정해 주세요.', 'info');
      pform.scrollIntoView({ behavior: 'smooth', block: 'center' });
      pform.elements.password.focus();
    }

    sb.auth.getSession().then(function (r) {
      var session = r.data.session;
      if (!session) {
        var le = linkError();
        location.replace('login.html?next=mypage.html' + (le ? '#error_code=otp_expired' : ''));
        return;
      }
      me = session.user;
      return sb.from('customers').select('*').eq('id', me.id).maybeSingle().then(function (q) {
        $('#mypage-loading').hidden = true;
        if (q.error || !q.data) {
          showStatus(mstatus, q.error ? friendly(q.error) : '회원 정보를 찾지 못했어요. 문의해 주세요.', 'err');
          mform.hidden = false;
          return;
        }
        var c = q.data;
        $('#my-email').textContent = c.email;
        $('#my-joined').textContent = new Date(c.created_at).toLocaleDateString('ko-KR');
        $('#my-hello').textContent = c.name + '님, 반가워요.';
        FIELDS.forEach(function (k) { mform.elements[k].value = c[k] || ''; });
        mform.elements.phone.value = formatPhone(c.phone);
        mform.elements.marketing.checked = !!c.marketing_agreed;
        mform.hidden = false;
        $('#mypage-side').hidden = false;
        if (params.has('welcome')) showStatus(mstatus, '가입을 환영해요!', 'ok');
        if (recovering) focusPassword();
      });
    }).catch(function (err) {
      $('#mypage-loading').hidden = true;
      showStatus(mstatus, friendly(err), 'err');
      mform.hidden = false;
    });

    function formatPhone(p) {
      p = digits(p);
      if (/^02/.test(p)) return p.replace(/^(02)(\d{3,4})(\d{4})$/, '$1-$2-$3');
      return p.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
    }

    $('#addr-search').addEventListener('click', function () {
      if (!window.daum || !window.daum.Postcode) { showStatus(mstatus, '주소 검색을 불러오지 못했어요. 주소를 직접 적어 주셔도 됩니다.', 'info'); return; }
      new window.daum.Postcode({
        oncomplete: function (d) {
          mform.elements.postcode.value = d.zonecode;
          mform.elements.address.value = d.roadAddress || d.jibunAddress;
          mform.elements.address_detail.focus();
        }
      }).open();
    });

    mform.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!me) return;
      var f = mform.elements;
      var first = null;
      function check(el, bad) { if (mark(el, bad) && !first) first = el; }
      check(f.name, !f.name.value.trim());
      check(f.phone, !phoneOk(f.phone.value));
      check(f.postcode, f.postcode.value.trim() !== '' && !/^[0-9]{5}$/.test(f.postcode.value.trim()));
      if (first) { showStatus(mstatus, first === f.phone ? '전화번호를 확인해 주세요.' : '빨간색으로 표시된 칸을 확인해 주세요.', 'err'); first.focus(); return; }

      var change = {
        name: f.name.value.trim(),
        phone: digits(f.phone.value),
        company_name: f.company_name.value.trim() || null,
        postcode: f.postcode.value.trim() || null,
        address: f.address.value.trim() || null,
        address_detail: f.address_detail.value.trim() || null,
        marketing_agreed: f.marketing.checked
      };
      busy(mbtn, true, '저장하는 중…');
      sb.from('customers').update(change).eq('id', me.id).select('name').then(function (r) {
        busy(mbtn, false);
        if (r.error || !r.data || !r.data.length) { showStatus(mstatus, r.error ? friendly(r.error) : '저장하지 못했어요. 다시 로그인해 주세요.', 'err'); return; }
        $('#my-hello').textContent = r.data[0].name + '님, 반가워요.';
        showStatus(mstatus, '저장했어요.', 'ok');
      });
    });

    pform.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = pform.elements;
      var bad = mark(f.password, !passwordOk(f.password.value));
      var bad2 = mark(f.password2, f.password2.value !== f.password.value);
      if (bad || bad2) {
        showStatus(pstatus, bad ? '비밀번호는 영문과 숫자를 섞어 8자 이상으로 정해 주세요.' : '비밀번호 확인이 위와 같지 않아요.', 'err');
        return;
      }
      var b = $('button[type=submit]', pform);
      busy(b, true, '바꾸는 중…');
      sb.auth.updateUser({ password: f.password.value }).then(function (r) {
        busy(b, false);
        if (r.error) { showStatus(pstatus, friendly(r.error), 'err'); return; }
        pform.reset();
        showStatus(pstatus, '비밀번호를 바꿨어요.', 'ok');
      });
    });

    $('#logout-btn').addEventListener('click', function () {
      sb.auth.signOut().then(function () { location.replace('index.html'); });
    });
  }
})();
