/* 플레인홈 관리자 화면
 * - 관리자 계정(admins 표에 있는 계정)만 데이터를 볼 수 있습니다. 실제 차단은 데이터베이스(RLS)가 합니다.
 * - 회원 로그인과 섞이지 않도록 로그인 정보를 따로 보관합니다 (storageKey).
 * - 고객이 쓴 글은 모두 textContent로 넣습니다 (innerHTML 금지: 해킹 코드 실행 방지).
 */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://yajzocyvoposisoxibhn.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_fW7Pn42yusb_WpBIOtmEmw_-Z0FvfW_';
  var ADMIN_DOMAIN = '@plainhome.test'; // 아이디에 @가 없으면 붙임 (admin → admin@plainhome.test)
  var STATUSES = ['접수', '연락함', '상담완료', '계약', '보류'];
  var QUOTE_STATUSES = ['작성', '발송', '계약', '완료', '취소'];

  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { storageKey: 'plainhome-admin-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });

  var $ = function (id) { return document.getElementById(id); };
  var data = { inquiries: null, customers: null, quotes: null, payments: null };
  var currentCustomer = null;
  var editingQuote = null;

  /* ---------- 작은 도구들 ---------- */
  function el(tag, props, children) {
    var n = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      if (k === 'text') n.textContent = props[k];
      else if (k === 'class') n.className = props[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), props[k]);
      else if (props[k] !== null && props[k] !== undefined && props[k] !== false) n.setAttribute(k, props[k]);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(ts, withTime) {
    if (!ts) return '-';
    var d = new Date(ts);
    var s = d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
    return withTime === false ? s : s + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fmtPhone(p) {
    p = (p || '').replace(/\D/g, '');
    if (/^02/.test(p)) return p.replace(/^(02)(\d{3,4})(\d{4})$/, '$1-$2-$3');
    return p.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
  }
  function digits(s) { return (s || '').replace(/\D/g, ''); }
  function won(n) { return (Number(n) || 0).toLocaleString('ko-KR') + '원'; }
  function toast(msg, isErr) {
    var t = $('toast');
    t.textContent = msg; t.className = 'ad-toast' + (isErr ? ' err' : ''); t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.hidden = true; }, isErr ? 4500 : 2200);
  }
  function fail(error, fallback) {
    console.error(error);
    if (error && /JWT|token|not authenticated/i.test(error.message || '')) { showLogin('로그인이 만료됐어요. 다시 로그인해 주세요.'); return; }
    toast(fallback || '저장하지 못했어요. 잠시 후 다시 시도해 주세요.', true);
  }
  function matches(q, fields) {
    if (!q) return true;
    q = q.toLowerCase();
    var qd = digits(q);
    return fields.some(function (f) {
      if (!f) return false;
      f = String(f).toLowerCase();
      return f.indexOf(q) !== -1 || (qd.length >= 3 && digits(f).indexOf(qd) !== -1);
    });
  }
  function telLink(p) { return el('a', { href: 'tel:' + digits(p), text: fmtPhone(p) }); }
  function mailLink(m) { return m ? el('a', { href: 'mailto:' + m, text: m }) : null; }
  function payLink(q, type) {
    var u = new URL('../pay/', location.href);
    u.searchParams.set('quote', q.quote_no);
    u.searchParams.set('amount', String(type === '계약금' ? q.deposit_amount : q.balance_amount));
    u.searchParams.set('type', type);
    u.searchParams.set('name', q.client_name);
    return u.href;
  }
  function copy(text, label) {
    var done = function () { toast(label + ' 링크를 복사했어요. 카톡이나 문자에 붙여 넣으세요.'); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { window.prompt('아래 링크를 복사하세요', text); });
    } else window.prompt('아래 링크를 복사하세요', text);
  }
  function passwordOk(p) { return p.length >= 8 && /[A-Za-z]/.test(p) && /[0-9]/.test(p); }

  /* ---------- 로그인 ---------- */
  function showView(name) {
    $('loading-view').hidden = name !== 'loading';
    $('login-view').hidden = name !== 'login';
    $('app-view').hidden = name !== 'app';
    $('ad-user').hidden = name !== 'app';
  }
  function showLogin(msg) {
    sb.auth.signOut().catch(function () {});
    data = { inquiries: null, customers: null, quotes: null, payments: null };
    showView('login');
    $('login-msg').textContent = msg || '';
    $('login-msg').className = 'ad-msg';
  }

  function enter(user) {
    return sb.from('admins').select('user_id').eq('user_id', user.id).maybeSingle().then(function (r) {
      if (r.error || !r.data) { showLogin('관리자 계정이 아니에요.'); return; }
      showView('app');
      openTab(tabFromHash());
    });
  }

  $('login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, msg = $('login-msg');
    var id = f.userid.value.trim(), pw = f.password.value.trim(); // 복사할 때 딸려 온 앞뒤 빈칸 제거
    if (!id || !pw) { msg.textContent = '아이디와 비밀번호를 입력해 주세요.'; return; }
    if (HANGUL.test(id + pw)) { msg.textContent = '한글로 입력됐어요. 키보드의 한/영 키를 눌러 영문으로 바꾼 뒤 다시 입력해 주세요.'; return; }
    if (id.indexOf('@') === -1) id += ADMIN_DOMAIN;
    var btn = f.querySelector('button[type="submit"]');
    btn.disabled = true; msg.textContent = '';
    sb.auth.signInWithPassword({ email: id, password: pw }).then(function (r) {
      btn.disabled = false;
      if (r.error) {
        msg.textContent = /invalid login/i.test(r.error.message) ? '아이디 또는 비밀번호가 맞지 않아요.'
          : /rate|too many/i.test(r.error.message) ? '시도가 너무 많아요. 잠시 후 다시 해 주세요.'
          : '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.';
        return;
      }
      f.password.value = '';
      enter(r.data.user);
    });
  });

  // 비밀번호 보기 · 한글 입력 · Caps Lock 안내 (비밀번호 칸은 가려져 있어 잘못 입력해도 안 보이므로)
  var HANGUL = /[\u3131-\u318E\uAC00-\uD7A3]/;
  $('pw-show').addEventListener('change', function () { $('login-form').password.type = this.checked ? 'text' : 'password'; });
  function loginHint(e) {
    var f = $('login-form'), h = '';
    if (HANGUL.test(f.userid.value + f.password.value)) h = '한글 입력 중 (한/영 키 확인)';
    else if (e && e.getModifierState && e.getModifierState('CapsLock')) h = 'Caps Lock이 켜져 있어요';
    $('pw-hint').textContent = h;
  }
  ['keyup', 'input'].forEach(function (ev) { $('login-form').addEventListener(ev, loginHint); });

  $('logout-btn').addEventListener('click', function () { showLogin('로그아웃했어요.'); $('login-msg').className = 'ad-msg ok'; });

  /* ---------- 탭 ---------- */
  var TABS = ['inquiries', 'customers', 'quotes', 'payments'];
  function tabFromHash() { var h = location.hash.slice(1); return TABS.indexOf(h) !== -1 ? h : 'inquiries'; }
  function openTab(name) {
    document.querySelectorAll('.ad-tabs [data-tab]').forEach(function (b) {
      b.setAttribute('aria-selected', b.getAttribute('data-tab') === name ? 'true' : 'false');
    });
    TABS.forEach(function (t) { $('panel-' + t).hidden = t !== name; });
    if (location.hash.slice(1) !== name) history.replaceState(null, '', '#' + name);
    if (!data.inquiries && name !== 'inquiries') load('inquiries'); // 새 상담 건수 배지
    load(name, !!data[name]);
  }
  document.querySelectorAll('.ad-tabs [data-tab]').forEach(function (b) {
    b.addEventListener('click', function () { openTab(b.getAttribute('data-tab')); });
  });
  document.querySelectorAll('[data-reload]').forEach(function (b) {
    b.addEventListener('click', function () { load(b.getAttribute('data-reload')); });
  });

  function load(name, cachedOk) {
    if (cachedOk) { render(name); return Promise.resolve(); }
    var q;
    if (name === 'inquiries') q = sb.from('inquiries').select('*').order('created_at', { ascending: false }).limit(1000);
    if (name === 'customers') q = sb.from('customers').select('*').order('created_at', { ascending: false }).limit(2000);
    if (name === 'quotes') q = sb.from('quotes').select('*').order('created_at', { ascending: false }).limit(1000);
    if (name === 'payments') q = sb.from('payments').select('*, quotes(quote_no, client_name)').order('created_at', { ascending: false }).limit(1000);
    return q.then(function (r) {
      if (r.error) { fail(r.error, '목록을 불러오지 못했어요.'); return; }
      data[name] = r.data;
      render(name);
    });
  }
  function render(name) {
    if (name === 'inquiries') { renderInquiries(); updateNewCount(); }
    if (name === 'customers') renderCustomers();
    if (name === 'quotes') renderQuotes();
    if (name === 'payments') renderPayments();
  }

  /* ---------- 상담 신청 ---------- */
  function updateNewCount() {
    var n = (data.inquiries || []).filter(function (r) { return r.status === '접수'; }).length;
    $('count-new').hidden = !n; $('count-new').textContent = n;
  }
  function renderInquiries() {
    var list = $('inq-list'), st = $('inq-status').value, q = $('inq-search').value.trim();
    list.textContent = '';
    var rows = (data.inquiries || []).filter(function (r) {
      return (!st || r.status === st) && matches(q, [r.name, r.phone, r.email, r.message, r.memo, r.industry]);
    });
    if (!rows.length) {
      list.appendChild(el('p', { class: 'ad-empty', text: data.inquiries && data.inquiries.length ? '조건에 맞는 상담 신청이 없어요.' : '아직 들어온 상담 신청이 없어요. 홈페이지 상담 신청 양식으로 들어오면 여기에 보여요.' }));
      return;
    }
    rows.forEach(function (r) { list.appendChild(inquiryCard(r)); });
  }
  function inquiryCard(r) {
    var status = el('select', { class: 'ad-status', 'aria-label': '진행 상태' },
      STATUSES.map(function (s) { var o = el('option', { text: s }); if (s === r.status) o.selected = true; return o; }));
    var card;
    status.addEventListener('change', function () {
      var v = status.value;
      sb.from('inquiries').update({ status: v }).eq('id', r.id).then(function (res) {
        if (res.error) { status.value = r.status; fail(res.error); return; }
        r.status = v; card.classList.toggle('is-new', v === '접수'); updateNewCount();
        toast('진행 상태를 \'' + v + '\'(으)로 바꿨어요.');
      });
    });
    var memo = el('textarea', { rows: 1, maxlength: 2000, placeholder: '메모 (고객에게 안 보여요)', 'aria-label': '메모' });
    memo.value = r.memo || '';
    var save = el('button', { type: 'button', class: 'ad-btn-mini', text: '메모 저장', onclick: function () {
      var v = memo.value.trim() || null;
      sb.from('inquiries').update({ memo: v }).eq('id', r.id).then(function (res) {
        if (res.error) { fail(res.error); return; }
        r.memo = v; toast('메모를 저장했어요.');
      });
    } });

    card = el('article', { class: 'ad-item' + (r.status === '접수' ? ' is-new' : '') }, [
      el('div', { class: 'ad-item-head' }, [
        el('span', { class: 'who', text: r.name }),
        el('span', { class: 'ad-tag blue', text: r.industry }),
        r.plan ? el('span', { class: 'ad-tag', text: r.plan }) : null,
        r.customer_id ? el('span', { class: 'ad-tag coral', text: '회원' }) : null,
        el('span', { class: 'when', text: fmtDate(r.created_at) }),
        status
      ]),
      el('div', { class: 'ad-contact' }, [telLink(r.phone), mailLink(r.email)]),
      el('div', { class: 'ad-message', text: r.message }),
      el('div', { class: 'ad-memo' }, [memo, save]),
      el('div', { class: 'ad-item-foot' }, [
        r.customer_id ? el('button', { type: 'button', class: 'ad-btn-mini', text: '회원 정보 보기', onclick: function () { openCustomerById(r.customer_id); } }) : null,
        el('button', { type: 'button', class: 'ad-btn-mini', text: '이 상담으로 견적 만들기', onclick: function () {
          openQuote(null, { client_name: r.name, customer_id: r.customer_id, inquiry_id: r.id });
        } }),
        el('button', { type: 'button', class: 'ad-btn-mini ad-danger', text: '삭제', onclick: function () {
          if (!confirm(r.name + '님의 상담 신청을 지울까요? 되돌릴 수 없어요.')) return;
          sb.from('inquiries').delete().eq('id', r.id).then(function (res) {
            if (res.error) { fail(res.error, '지우지 못했어요.'); return; }
            data.inquiries = data.inquiries.filter(function (x) { return x.id !== r.id; });
            renderInquiries(); updateNewCount(); toast('지웠어요.');
          });
        } })
      ])
    ]);
    return card;
  }
  $('inq-status').addEventListener('change', renderInquiries);
  $('inq-search').addEventListener('input', renderInquiries);

  /* ---------- 회원 ---------- */
  function renderCustomers() {
    var body = $('cus-list'), q = $('cus-search').value.trim();
    body.textContent = '';
    var rows = (data.customers || []).filter(function (c) {
      return matches(q, [c.name, c.phone, c.company_name, c.email, c.address]);
    });
    rows.forEach(function (c) {
      body.appendChild(el('tr', { class: 'click', tabindex: 0, onclick: function () { openCustomer(c); },
        onkeydown: function (e) { if (e.key === 'Enter') openCustomer(c); } }, [
        el('td', { text: fmtDate(c.created_at, false) }),
        el('td', {}, [el('b', { text: c.name })]),
        el('td', { text: c.company_name || '-' }),
        el('td', { text: fmtPhone(c.phone) }),
        el('td', { text: c.email }),
        el('td', {}, [el('span', { class: 'ad-tag' + (c.marketing_agreed ? ' blue' : ''), text: c.marketing_agreed ? '동의' : '미동의' })])
      ]));
    });
    var empty = $('cus-empty');
    empty.hidden = rows.length > 0;
    empty.textContent = data.customers && data.customers.length ? '검색 결과가 없어요.' : '아직 가입한 회원이 없어요.';
  }
  $('cus-search').addEventListener('input', renderCustomers);

  $('cus-csv').addEventListener('click', function () {
    var rows = data.customers || [];
    if (!rows.length) { toast('내려받을 회원이 없어요.', true); return; }
    var head = ['가입일', '이름', '전화번호', '사무소', '이메일', '우편번호', '주소', '상세주소', '마케팅 동의'];
    var cell = function (v) {
      v = v === null || v === undefined ? '' : String(v);
      if (/^[=+\-@]/.test(v)) v = "'" + v; // 엑셀 수식 실행 방지
      return '"' + v.replace(/"/g, '""') + '"';
    };
    var lines = [head.map(cell).join(',')].concat(rows.map(function (c) {
      return [fmtDate(c.created_at, false), c.name, fmtPhone(c.phone), c.company_name, c.email, c.postcode, c.address, c.address_detail, c.marketing_agreed ? '동의' : '미동의'].map(cell).join(',');
    }));
    var blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = el('a', { href: URL.createObjectURL(blob), download: '플레인홈_회원_' + fmtDate(new Date(), false).replace(/\./g, '') + '.csv' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  function openCustomerById(id) {
    var go = function () {
      var c = (data.customers || []).filter(function (x) { return x.id === id; })[0];
      if (c) openCustomer(c); else toast('회원 정보를 찾지 못했어요. (탈퇴했을 수 있어요)', true);
    };
    if (data.customers) go(); else load('customers').then(go);
  }

  function openCustomer(c) {
    currentCustomer = c;
    var f = $('cus-form');
    $('cus-title').textContent = c.name + (c.company_name ? ' · ' + c.company_name : '');
    var meta = $('cus-meta'); meta.textContent = '';
    [['아이디(이메일)', c.email], ['가입일', fmtDate(c.created_at)], ['수정일', fmtDate(c.updated_at)],
     ['약관 · 개인정보 동의', fmtDate(c.privacy_agreed_at)]].forEach(function (p) {
      meta.appendChild(el('dt', { text: p[0] })); meta.appendChild(el('dd', { text: p[1] }));
    });
    ['name', 'company_name', 'postcode', 'address', 'address_detail'].forEach(function (k) { f[k].value = c[k] || ''; });
    f.phone.value = fmtPhone(c.phone);
    f.marketing_agreed.checked = !!c.marketing_agreed;
    $('cus-msg').textContent = '';
    f.querySelectorAll('[aria-invalid]').forEach(function (n) { n.removeAttribute('aria-invalid'); });
    $('note-form').body.value = '';
    loadNotes(c.id);
    loadRelated(c.id);
    $('cus-dialog').showModal();
  }

  $('cus-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, msg = $('cus-msg'), c = currentCustomer;
    var row = {
      name: f.name.value.trim(),
      phone: digits(f.phone.value),
      company_name: f.company_name.value.trim() || null,
      postcode: f.postcode.value.trim() || null,
      address: f.address.value.trim() || null,
      address_detail: f.address_detail.value.trim() || null,
      marketing_agreed: f.marketing_agreed.checked
    };
    f.name.setAttribute('aria-invalid', !row.name);
    f.phone.setAttribute('aria-invalid', !/^0[0-9]{8,10}$/.test(row.phone));
    f.postcode.setAttribute('aria-invalid', !!row.postcode && !/^[0-9]{5}$/.test(row.postcode));
    if (!row.name) { msg.textContent = '이름을 입력해 주세요.'; return; }
    if (!/^0[0-9]{8,10}$/.test(row.phone)) { msg.textContent = '전화번호를 확인해 주세요. (예: 010-1234-5678)'; return; }
    if (row.postcode && !/^[0-9]{5}$/.test(row.postcode)) { msg.textContent = '우편번호는 숫자 5자리예요.'; return; }
    msg.textContent = '';
    sb.from('customers').update(row).eq('id', c.id).select().single().then(function (r) {
      if (r.error) { fail(r.error); return; }
      Object.assign(c, r.data);
      renderCustomers();
      $('cus-title').textContent = c.name + (c.company_name ? ' · ' + c.company_name : '');
      msg.textContent = '저장했어요.'; msg.className = 'ad-msg ok';
      setTimeout(function () { msg.className = 'ad-msg'; msg.textContent = ''; }, 2500);
    });
  });

  $('cus-quote').addEventListener('click', function () {
    var c = currentCustomer;
    $('cus-dialog').close();
    openQuote(null, { client_name: c.company_name || c.name, customer_id: c.id });
  });

  function loadNotes(id) {
    var ul = $('note-list'); ul.textContent = '';
    sb.from('customer_notes').select('*').eq('customer_id', id).order('created_at', { ascending: false }).then(function (r) {
      if (r.error) { fail(r.error, '기록을 불러오지 못했어요.'); return; }
      if (currentCustomer.id !== id) return;
      ul.textContent = '';
      if (!r.data.length) { ul.appendChild(el('li', { class: 'none', text: '아직 기록이 없어요.' })); return; }
      r.data.forEach(function (n) {
        ul.appendChild(el('li', {}, [
          el('p', { text: n.body }),
          el('time', { text: fmtDate(n.created_at) }),
          el('button', { type: 'button', 'aria-label': '기록 지우기', text: '×', onclick: function () {
            if (!confirm('이 기록을 지울까요?')) return;
            sb.from('customer_notes').delete().eq('id', n.id).then(function (res) {
              if (res.error) { fail(res.error, '지우지 못했어요.'); return; }
              loadNotes(id);
            });
          } })
        ]));
      });
    });
  }
  $('note-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var body = e.target.body.value.trim(), id = currentCustomer.id;
    if (!body) return;
    sb.from('customer_notes').insert({ customer_id: id, body: body }).then(function (r) {
      if (r.error) { fail(r.error); return; }
      e.target.body.value = '';
      loadNotes(id); toast('기록을 추가했어요.');
    });
  });

  function loadRelated(id) {
    var ul = $('cus-related'); ul.textContent = '';
    Promise.all([
      sb.from('inquiries').select('id, created_at, status, industry').eq('customer_id', id).order('created_at', { ascending: false }),
      sb.from('quotes').select('id, quote_no, total_amount, status').eq('customer_id', id).order('created_at', { ascending: false }),
      sb.from('payments').select('id, approved_at, created_at, kind, amount, status').eq('customer_id', id).order('created_at', { ascending: false })
    ]).then(function (rs) {
      if (currentCustomer.id !== id) return;
      var err = rs.filter(function (r) { return r.error; })[0];
      if (err) { fail(err.error, '관련 내역을 불러오지 못했어요.'); return; }
      rs[0].data.forEach(function (x) {
        ul.appendChild(el('li', {}, [el('span', { class: 'ad-tag blue', text: '상담' }), fmtDate(x.created_at, false) + ' · ' + x.industry, el('span', { class: 'ad-tag', text: x.status })]));
      });
      rs[1].data.forEach(function (x) {
        ul.appendChild(el('li', {}, [el('span', { class: 'ad-tag coral', text: '견적' }), x.quote_no + ' · ' + won(x.total_amount), el('span', { class: 'ad-tag', text: x.status })]));
      });
      rs[2].data.forEach(function (x) {
        ul.appendChild(el('li', {}, [el('span', { class: 'ad-tag', text: '결제' }), fmtDate(x.approved_at || x.created_at, false) + ' · ' + x.kind + ' ' + won(x.amount), el('span', { class: 'ad-tag', text: x.status })]));
      });
      if (!ul.children.length) ul.appendChild(el('li', { class: 'none', text: '아직 없어요.' }));
    });
  }

  /* ---------- 견적 ---------- */
  function renderQuotes() {
    var list = $('quo-list'), q = $('quo-search').value.trim();
    list.textContent = '';
    var rows = (data.quotes || []).filter(function (x) { return matches(q, [x.quote_no, x.client_name, x.title, x.memo]); });
    if (!rows.length) {
      list.appendChild(el('p', { class: 'ad-empty', text: data.quotes && data.quotes.length ? '검색 결과가 없어요.' : '아직 만든 견적이 없어요. \'+ 새 견적\'을 눌러 만들면 결제 링크가 함께 생겨요.' }));
      return;
    }
    rows.forEach(function (x) { list.appendChild(quoteCard(x)); });
  }
  function quoteCard(x) {
    var status = el('select', { class: 'ad-status', 'aria-label': '견적 상태' },
      QUOTE_STATUSES.map(function (s) { var o = el('option', { text: s }); if (s === x.status) o.selected = true; return o; }));
    status.addEventListener('change', function () {
      var v = status.value;
      sb.from('quotes').update({ status: v }).eq('id', x.id).then(function (res) {
        if (res.error) { status.value = x.status; fail(res.error); return; }
        x.status = v; toast('견적 상태를 \'' + v + '\'(으)로 바꿨어요.');
      });
    });
    return el('article', { class: 'ad-item' }, [
      el('div', { class: 'ad-item-head' }, [
        el('span', { class: 'who', text: x.client_name }),
        el('span', { class: 'ad-tag blue', text: x.quote_no }),
        x.customer_id ? el('span', { class: 'ad-tag coral', text: '회원' }) : null,
        el('span', { class: 'when', text: fmtDate(x.created_at, false) + (x.valid_until ? ' · 유효기간 ' + x.valid_until.replace(/-/g, '.') : '') }),
        status
      ]),
      el('div', { class: 'ad-contact', text: x.title }),
      el('div', { class: 'ad-money' }, [
        el('span', { text: '합계' }), el('span', { text: '계약금' }), el('span', { text: '잔금' }),
        el('b', { text: won(x.total_amount) }), el('b', { text: won(x.deposit_amount) }), el('b', { text: won(x.balance_amount) })
      ]),
      x.memo ? el('div', { class: 'ad-message', text: x.memo }) : null,
      el('div', { class: 'ad-item-foot' }, [
        x.deposit_amount > 0 ? el('button', { type: 'button', class: 'ad-btn-mini', text: '계약금 결제 링크 복사', onclick: function () { copy(payLink(x, '계약금'), '계약금 결제'); } }) : null,
        x.balance_amount > 0 ? el('button', { type: 'button', class: 'ad-btn-mini', text: '잔금 결제 링크 복사', onclick: function () { copy(payLink(x, '잔금'), '잔금 결제'); } }) : null,
        x.customer_id ? el('button', { type: 'button', class: 'ad-btn-mini', text: '회원 정보', onclick: function () { openCustomerById(x.customer_id); } }) : null,
        el('button', { type: 'button', class: 'ad-btn-mini', text: '수정', onclick: function () { openQuote(x); } }),
        el('button', { type: 'button', class: 'ad-btn-mini ad-danger', text: '삭제', onclick: function () {
          if (!confirm('견적 ' + x.quote_no + '를 지울까요? 되돌릴 수 없어요.')) return;
          sb.from('quotes').delete().eq('id', x.id).then(function (res) {
            if (res.error) {
              if (res.error.code === '23503') toast('결제 기록이 있는 견적은 지울 수 없어요. 상태를 \'취소\'로 바꿔 주세요.', true);
              else fail(res.error, '지우지 못했어요.');
              return;
            }
            data.quotes = data.quotes.filter(function (y) { return y.id !== x.id; });
            renderQuotes(); toast('지웠어요.');
          });
        } })
      ])
    ]);
  }
  $('quo-search').addEventListener('input', renderQuotes);
  $('quo-new').addEventListener('click', function () { openQuote(null, {}); });

  function moneyInput(input) {
    input.addEventListener('input', function () {
      var n = digits(input.value);
      input.value = n ? Number(n).toLocaleString('ko-KR') : '';
      updateBalance();
    });
  }
  function updateBalance() {
    var f = $('quo-form');
    var b = Number(digits(f.total_amount.value)) - Number(digits(f.deposit_amount.value));
    $('quo-balance').textContent = won(b);
    $('quo-balance').style.color = b < 0 ? 'var(--coral-deep)' : '';
  }
  moneyInput($('quo-form').total_amount);
  moneyInput($('quo-form').deposit_amount);

  function fillCustomerSelect(selected) {
    var sel = $('quo-form').customer_id;
    while (sel.options.length > 1) sel.remove(1);
    (data.customers || []).forEach(function (c) {
      var o = el('option', { value: c.id, text: c.name + (c.company_name ? ' · ' + c.company_name : '') + ' (' + fmtPhone(c.phone) + ')' });
      if (c.id === selected) o.selected = true;
      sel.appendChild(o);
    });
  }

  function openQuote(existing, preset) {
    editingQuote = existing;
    var f = $('quo-form'), src = existing || preset || {};
    f.reset();
    $('quo-title').textContent = existing ? '견적 수정' : '새 견적';
    $('quo-no').textContent = existing ? '견적번호 ' + existing.quote_no : '견적번호는 저장할 때 자동으로 붙어요 (예: PH-' + fmtDate(new Date(), false).replace(/\./g, '') + '-01)';
    f.client_name.value = src.client_name || '';
    f.title.value = src.title || '홈페이지 제작';
    f.total_amount.value = src.total_amount ? Number(src.total_amount).toLocaleString('ko-KR') : '';
    f.deposit_amount.value = src.deposit_amount ? Number(src.deposit_amount).toLocaleString('ko-KR') : '';
    f.valid_until.value = src.valid_until || '';
    f.status.value = src.status || '작성';
    f.memo.value = src.memo || '';
    f.inquiry_id.value = src.inquiry_id || '';
    $('quo-msg').textContent = '';
    updateBalance();
    var show = function () { fillCustomerSelect(src.customer_id || ''); $('quo-dialog').showModal(); };
    if (data.customers) show(); else load('customers').then(show);
  }

  function nextQuoteNo() {
    var prefix = 'PH-' + fmtDate(new Date(), false).replace(/\./g, '') + '-';
    return sb.from('quotes').select('quote_no').like('quote_no', prefix + '%').then(function (r) {
      var max = 0;
      (r.data || []).forEach(function (x) { var n = parseInt(x.quote_no.slice(prefix.length), 10); if (n > max) max = n; });
      return prefix + pad(max + 1);
    });
  }

  $('quo-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, msg = $('quo-msg');
    var total = Number(digits(f.total_amount.value)), deposit = Number(digits(f.deposit_amount.value));
    var row = {
      client_name: f.client_name.value.trim(),
      customer_id: f.customer_id.value || null,
      title: f.title.value.trim() || '홈페이지 제작',
      total_amount: total,
      deposit_amount: deposit,
      valid_until: f.valid_until.value || null,
      status: f.status.value,
      memo: f.memo.value.trim() || null
    };
    if (!row.client_name) { msg.textContent = '받는 분을 입력해 주세요.'; f.client_name.focus(); return; }
    if (!total) { msg.textContent = '합계 금액을 입력해 주세요.'; f.total_amount.focus(); return; }
    if (deposit > total) { msg.textContent = '계약금이 합계보다 클 수 없어요.'; f.deposit_amount.focus(); return; }
    msg.textContent = '';
    var btn = f.querySelector('button[type="submit"]'); btn.disabled = true;
    var done = function (r) {
      btn.disabled = false;
      if (r.error) { fail(r.error); return; }
      $('quo-dialog').close();
      toast(editingQuote ? '견적을 고쳤어요.' : '견적 ' + r.data.quote_no + '를 만들었어요. 결제 링크를 복사해 보내세요.');
      if (location.hash !== '#quotes') openTab('quotes');
      load('quotes');
    };
    if (editingQuote) {
      sb.from('quotes').update(row).eq('id', editingQuote.id).select().single().then(done);
      return;
    }
    if (f.inquiry_id.value) row.inquiry_id = Number(f.inquiry_id.value);
    var attempt = function (tries) {
      nextQuoteNo().then(function (no) {
        row.quote_no = no;
        sb.from('quotes').insert(row).select().single().then(function (r) {
          if (r.error && r.error.code === '23505' && tries < 3) { attempt(tries + 1); return; }
          done(r);
        });
      });
    };
    attempt(0);
  });

  /* ---------- 결제 ---------- */
  function renderPayments() {
    var body = $('pay-list'); body.textContent = '';
    var rows = data.payments || [];
    rows.forEach(function (p) {
      var receipt = p.receipt_url && /^https:\/\//.test(p.receipt_url)
        ? el('a', { href: p.receipt_url, target: '_blank', rel: 'noopener', text: '보기' }) : document.createTextNode('-');
      body.appendChild(el('tr', {}, [
        el('td', { text: fmtDate(p.approved_at || p.created_at) }),
        el('td', { text: p.quotes ? p.quotes.quote_no + ' · ' + p.quotes.client_name : '-' }),
        el('td', { text: p.kind }),
        el('td', {}, [el('b', { text: won(p.amount) })]),
        el('td', {}, [el('span', { class: 'ad-tag' + (p.status === '완료' ? ' blue' : p.status === '대기' ? '' : ' coral'), text: p.status })]),
        el('td', { text: p.method || '-' }),
        el('td', { text: (p.payer_name || '-') + (p.payer_phone ? ' · ' + fmtPhone(p.payer_phone) : '') }),
        el('td', {}, [receipt])
      ]));
    });
    $('pay-empty').hidden = rows.length > 0;
    $('pay-empty').textContent = '아직 결제 기록이 없어요. 결제 승인 서버를 연결하면 토스 결제가 여기에 자동으로 쌓여요.';
  }

  /* ---------- 비밀번호 변경 ---------- */
  $('pw-open').addEventListener('click', function () { $('pw-form').reset(); $('pw-msg').textContent = ''; $('pw-msg').className = 'ad-msg'; $('pw-dialog').showModal(); });
  $('pw-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, msg = $('pw-msg');
    msg.className = 'ad-msg';
    if (!passwordOk(f.password.value)) { msg.textContent = '8자 이상, 영문과 숫자를 함께 넣어 주세요.'; return; }
    if (f.password.value !== f.password2.value) { msg.textContent = '두 비밀번호가 서로 달라요.'; return; }
    sb.auth.updateUser({ password: f.password.value }).then(function (r) {
      if (r.error) {
        msg.textContent = /different from the old/i.test(r.error.message) ? '지금 비밀번호와 다른 비밀번호를 넣어 주세요.' : '바꾸지 못했어요. 다시 로그인한 뒤 시도해 주세요.';
        return;
      }
      f.reset();
      msg.textContent = '비밀번호를 바꿨어요. 다음 로그인부터 새 비밀번호를 쓰세요.'; msg.className = 'ad-msg ok';
    });
  });

  /* ---------- 대화상자 닫기 ---------- */
  document.querySelectorAll('dialog').forEach(function (d) {
    d.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) d.close();
      else if (e.target === d) { // 바깥(어두운 부분) 클릭
        var r = d.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
      }
    });
  });

  /* ---------- 시작 ---------- */
  sb.auth.getSession().then(function (r) {
    var s = r.data && r.data.session;
    if (s) enter(s.user); else showLogin();
  });
})();
