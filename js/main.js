(function () {
  'use strict';

  var header = document.querySelector('.site-header');
  var toggle = document.querySelector('.menu-toggle');
  var mobileNav = document.getElementById('mobile-nav');
  var SESSION_KEY = 'sb-yajzocyvoposisoxibhn-auth-token'; // Supabase가 브라우저에 남기는 로그인 기록 이름

  // 로그인돼 있으면 메뉴의 "로그인"을 "내 정보"로 바꿈
  // (Supabase가 브라우저에 남겨 두는 로그인 기록이 있는지만 확인)
  try {
    if (localStorage.getItem(SESSION_KEY)) {
      document.querySelectorAll('[data-auth-link]').forEach(function (a) {
        a.textContent = '내 정보';
        a.href = 'mypage.html';
      });
    }
  } catch (e) { /* 저장소를 못 쓰는 브라우저는 그대로 둠 */ }

  // 스크롤하면 헤더에 배경을 깔아 아래 섹션 위에서도 메뉴가 잘 보이게 함
  // 첫 화면을 지나면 오른쪽 아래에 빠른 연락 아이콘(이메일·전화)을 보여 줌
  var quick = document.getElementById('quick-contact');
  var isSub = document.body.classList.contains('sub-page');
  function onScroll() {
    // 홈이 아닌 페이지에서는 메뉴 배경을 항상 깔아 글자가 잘 보이게 함
    header.classList.toggle('scrolled', window.scrollY > 24 || isSub);
    if (quick) quick.classList.toggle('show', window.scrollY > 600 || (isSub && !document.body.classList.contains('page-contact')));
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // 모바일 메뉴 열기/닫기
  function setMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    mobileNav.classList.toggle('open', open);
    header.classList.toggle('menu-open', open);
  }
  toggle.addEventListener('click', function () {
    setMenu(toggle.getAttribute('aria-expanded') !== 'true');
  });
  mobileNav.addEventListener('click', function (e) {
    if (e.target.closest('a')) setMenu(false);
  });
  window.addEventListener('resize', function () {
    if (window.innerWidth > 860) setMenu(false);
  });

  // 아직 개설 전인 연락 수단(카카오톡 채널)은 안내만 표시
  document.querySelectorAll('[data-placeholder="kakao"]').forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();
      alert('카카오톡 채널은 준비 중입니다. 전화나 이메일로 연락 주세요.');
    });
  });

  // 섹션이 화면에 들어올 때 부드럽게 나타나게 함
  var targets = document.querySelectorAll(
    '.section-head, .mood-head, .gallery figure, .service-card, .work-card, .process-list li, .price-card, .about-photo, .about-copy, .contact-inner'
  );
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    targets.forEach(function (el) {
      el.classList.add('reveal');
      io.observe(el);
    });
  }

  // 예전 주소(index.html#pricing 등)로 들어오면 새 페이지로 옮겨 줌
  var OLD_HASH = { work: 'work.html', services: 'services.html', process: 'services.html', pricing: 'pricing.html', about: 'about.html', contact: 'contact.html' };
  if (document.body.classList.contains('home') && OLD_HASH[location.hash.slice(1)]) {
    location.replace(OLD_HASH[location.hash.slice(1)]);
  }

  // ===== 온라인 상담 신청 =====
  // 상담 신청은 Supabase의 inquiries 표에 저장됩니다. (Supabase → Table Editor → inquiries 에서 확인)
  // 아래 주소와 키는 공개용입니다. 이 키로는 "보내기"만 되고, 남이 보낸 내용은 읽을 수 없습니다.
  var SUPABASE_URL = 'https://yajzocyvoposisoxibhn.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_fW7Pn42yusb_WpBIOtmEmw_-Z0FvfW_';

  // 로그인한 회원이면 그 회원의 상담 신청으로 저장 (아니면 비회원으로)
  function currentSession() {
    try {
      var s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (s && s.access_token && s.user && s.expires_at * 1000 > Date.now() + 30000) return s;
    } catch (e) {}
    return null;
  }
  function saveInquiry(row, session) {
    var headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
    var body = Object.assign({}, row);
    if (session) { headers.Authorization = 'Bearer ' + session.access_token; body.customer_id = session.user.id; }
    return fetch(SUPABASE_URL + '/rest/v1/inquiries', { method: 'POST', headers: headers, body: JSON.stringify(body) })
      .then(function (res) {
        // 로그인 기록이 낡았으면 비회원으로 다시 보냄
        if (res.status === 401 && session) return saveInquiry(row, null);
        return res;
      });
  }

  var form = document.getElementById('inquiry-form');
  if (form) {
    var status = form.querySelector('.inq-status');
    var submitBtn = form.querySelector('.inq-submit');

    function setStatus(msg, type) {
      status.textContent = msg;
      status.className = 'inq-status' + (type ? ' ' + type : '');
    }

    function validate() {
      var firstBad = null;
      form.querySelectorAll('[required]').forEach(function (el) {
        var bad = el.type === 'checkbox' ? !el.checked : !el.value.trim();
        if (!bad && el.name === 'phone') bad = !/^0[0-9]{8,10}$/.test(el.value.replace(/[^0-9]/g, ''));
        var wrap = el.closest('.inq-field') || el.closest('.inq-consent');
        if (wrap) wrap.classList.toggle('invalid', bad);
        if (bad && !firstBad) firstBad = el;
      });
      var email = form.elements.email;
      if (email.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
        email.closest('.inq-field').classList.add('invalid');
        if (!firstBad) firstBad = email;
      } else {
        email.closest('.inq-field').classList.remove('invalid');
      }
      return firstBad;
    }

    form.addEventListener('input', function (e) {
      var wrap = e.target.closest('.inq-field') || e.target.closest('.inq-consent');
      if (wrap) wrap.classList.remove('invalid');
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (form.elements._honey.value) return; // 스팸 봇

      var bad = validate();
      if (bad) {
        setStatus(bad.name === 'consent'
          ? '개인정보 수집 · 이용에 동의해 주세요.'
          : '빨간색으로 표시된 칸을 확인해 주세요.', 'err');
        bad.focus();
        return;
      }

      var row = {
        name: form.elements.name.value.trim(),
        phone: form.elements.phone.value.replace(/[^0-9]/g, ''),
        email: form.elements.email.value.trim() || null,
        industry: form.elements.industry.value,
        plan: form.elements.plan.value || null,
        message: form.elements.message.value.trim(),
        privacy_agreed: true
      };

      submitBtn.disabled = true;
      submitBtn.textContent = '보내는 중…';
      setStatus('', '');

      saveInquiry(row, currentSession())
        .then(function (res) {
          if (res.ok) {
            form.reset();
            setStatus('상담 신청이 접수되었습니다. 평일 기준 하루 안에 연락드릴게요. 감사합니다!', 'ok');
          } else if (res.status === 400) {
            setStatus('입력한 내용 중 맞지 않는 값이 있어요. 연락처와 이메일을 확인해 주세요.', 'err');
          } else {
            throw new Error('send failed');
          }
        })
        .catch(function () {
          setStatus('전송에 실패했어요. 잠시 후 다시 시도하시거나 전화 010-0482-7315 로 연락 주세요.', 'err');
        })
        .then(function () {
          submitBtn.disabled = false;
          submitBtn.textContent = '상담 신청하기';
        });
    });
  }

  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();
})();
