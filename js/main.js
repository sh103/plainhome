(function () {
  'use strict';

  var header = document.querySelector('.site-header');
  var toggle = document.querySelector('.menu-toggle');
  var mobileNav = document.getElementById('mobile-nav');

  // 스크롤하면 헤더에 배경을 깔아 아래 섹션 위에서도 메뉴가 잘 보이게 함
  // 첫 화면을 지나면 오른쪽 아래에 빠른 연락 아이콘(이메일·전화)을 보여 줌
  var quick = document.getElementById('quick-contact');
  function onScroll() {
    // 홈이 아닌 페이지에서는 메뉴 배경을 항상 깔아 글자가 잘 보이게 함
    header.classList.toggle('scrolled', window.scrollY > 24 || (currentPage && currentPage !== 'home'));
    if (quick) quick.classList.toggle('show', window.scrollY > 600 || (currentPage && currentPage !== 'home' && currentPage !== 'contact'));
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

  // ===== 메뉴별 페이지 전환 =====
  // 메뉴를 누르면 긴 한 장을 내리는 대신 그 메뉴의 내용만 보여 줌.
  // 주소 끝의 #work, #pricing 같은 표시로 페이지를 구분하므로 뒤로 가기도 그대로 됩니다.
  var PAGE_TITLES = { home: '', work: '작업사례', services: '서비스', pricing: '가격', about: '회사소개', contact: '상담 신청' };
  var baseTitle = document.title;
  var pageSections = Array.prototype.slice.call(document.querySelectorAll('[data-page]'));
  var navLinks = document.querySelectorAll('.main-nav a, .mobile-nav a:not(.btn)');
  var currentPage = null;

  function pagesOf(el) { return el.getAttribute('data-page').split(/\s+/); }

  function pageForHash(hash) {
    var id = hash.replace(/^#/, '');
    if (!id || id === 'top') return { page: 'home', target: null };
    var el = document.getElementById(id);
    var sec = el && el.closest('[data-page]');
    if (!sec) return { page: 'home', target: null };
    var page = pagesOf(sec)[0];
    return { page: page, target: el === sec || el.id === page ? null : el };
  }

  function showPage(hash, animate) {
    var r = pageForHash(hash);
    var first = true;
    pageSections.forEach(function (sec) {
      var on = pagesOf(sec).indexOf(r.page) > -1;
      sec.classList.toggle('page-off', !on);
      sec.classList.remove('page-first', 'page-enter');
      if (on && first) { if (r.page !== 'home') sec.classList.add('page-first'); first = false; }
      if (on && animate) { void sec.offsetWidth; sec.classList.add('page-enter'); }
    });
    navLinks.forEach(function (a) {
      var h = a.getAttribute('href');
      a.classList.toggle('active', h === '#' + r.page || (r.page === 'home' && h === '#top'));
    });
    document.title = PAGE_TITLES[r.page] ? PAGE_TITLES[r.page] + ' | 플레인홈 PLAINHOME' : baseTitle;
    currentPage = r.page;
    if (r.target) r.target.scrollIntoView({ behavior: 'instant', block: 'start' });
    else window.scrollTo({ top: 0, behavior: 'instant' });
    onScroll();
  }

  showPage(location.hash, false);
  window.addEventListener('hashchange', function () { showPage(location.hash, true); });
  // 이미 보고 있는 메뉴를 다시 누르면 맨 위로
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href') === (location.hash || '#top')) { e.preventDefault(); showPage(location.hash, false); }
  });

  // ===== 온라인 상담 신청 =====
  // 문의를 받을 주소. FormSubmit(무료, 가입 없음)을 쓰면
  // 'https://formsubmit.co/ajax/받을이메일주소' 형태로 넣으면 됩니다.
  // (처음 한 번 그 메일함으로 오는 확인 메일의 버튼을 눌러야 전달이 시작됩니다)
  // 비어 있으면 전송하지 않고 "연결 준비 중" 안내만 보여 줍니다.
  var INQUIRY_ENDPOINT = '';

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
        if (!bad && el.name === 'phone') bad = el.value.replace(/[^0-9]/g, '').length < 9;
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

      if (!INQUIRY_ENDPOINT) {
        setStatus('온라인 문의 접수는 아직 연결 준비 중이에요. 입력하신 내용은 전송되지 않았습니다. 전화나 이메일로 연락 부탁드립니다.', 'info');
        return;
      }

      var data = {
        '성함·사무소명': form.elements.name.value.trim(),
        '연락처': form.elements.phone.value.trim(),
        '이메일': form.elements.email.value.trim() || '(없음)',
        '업종': form.elements.industry.value,
        '관심 상품': form.elements.plan.value || '아직 모르겠어요',
        '문의 내용': form.elements.message.value.trim(),
        _subject: '[플레인홈] 새 상담 신청 - ' + form.elements.name.value.trim(),
        _template: 'table',
        _captcha: 'false'
      };
      if (data['이메일'] !== '(없음)') data._replyto = data['이메일'];

      submitBtn.disabled = true;
      submitBtn.textContent = '보내는 중…';
      setStatus('', '');

      fetch(INQUIRY_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(data)
      })
        .then(function (res) { return res.json().catch(function () { return {}; }).then(function (j) { return { ok: res.ok, j: j }; }); })
        .then(function (r) {
          if (r.ok && String(r.j.success) !== 'false') {
            form.reset();
            setStatus('상담 신청이 접수되었습니다. 평일 기준 하루 안에 연락드릴게요. 감사합니다!', 'ok');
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
