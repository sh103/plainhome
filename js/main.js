(function () {
  'use strict';

  var header = document.querySelector('.site-header');
  var toggle = document.querySelector('.menu-toggle');
  var mobileNav = document.getElementById('mobile-nav');

  // 스크롤하면 헤더에 배경을 깔아 아래 섹션 위에서도 메뉴가 잘 보이게 함
  function onScroll() {
    header.classList.toggle('scrolled', window.scrollY > 24);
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
    '.section-head, .service-card, .work-card, .process-list li, .price-card, .about-photo, .about-copy, .contact-inner'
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

  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();
})();
