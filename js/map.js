/* 찾아오는 길: 카카오 지도
 *
 * 지도를 띄우려면 카카오에서 무료로 받는 JavaScript 키가 필요합니다.
 *   1. https://developers.kakao.com 에 카카오 계정으로 로그인 → 위쪽 메뉴 "앱" → 앱 생성
 *   2. 만든 앱 → 왼쪽 "앱" → 플랫폼 키 → "JavaScript 키"를 복사해 아래 KAKAO_JS_KEY에 붙여 넣기
 *   3. JavaScript 키 → JavaScript SDK 도메인에 홈페이지 주소 등록
 *      (지금은 https://sh103.github.io , 도메인을 사면 https://plainhomeweb.com 도 추가)
 *   4. 카카오맵 사용 설정을 켜야 하는 경우: 앱 → 카카오맵 → 사용 설정 ON
 *
 * JavaScript 키는 원래 홈페이지에 공개되는 키라 여기에 적어도 괜찮습니다.
 * (등록한 도메인에서만 작동하므로 남이 가져가 쓸 수 없습니다)
 * 키가 비어 있으면 그림 지도와 "카카오맵에서 보기" 버튼이 대신 보입니다.
 */
(function () {
  'use strict';

  var KAKAO_JS_KEY = 'fd6ef1c298224c4ffae8cdd5e476b40a';

  // 사무실 위치: 실제 주소가 정해지면 좌표를 바꾸세요.
  // 좌표 찾기: 카카오맵에서 장소를 우클릭 → "이 위치의 주소" 또는 구글 지도에서 우클릭하면 숫자가 나옵니다.
  // 지금은 2호선 성수역 좌표입니다. (pages의 카카오맵 링크 주소에도 같은 좌표가 들어 있습니다)
  var PLACE = { name: '플레인홈', lat: 37.544581, lng: 127.055961 };

  var wrap = document.getElementById('loc-map');
  var canvas = document.getElementById('kakao-map');
  if (!wrap || !canvas || !KAKAO_JS_KEY) return;

  var sdk = document.createElement('script');
  sdk.src = 'https://dapi.kakao.com/v2/maps/sdk.js?autoload=false&appkey=' + encodeURIComponent(KAKAO_JS_KEY);
  sdk.onload = function () {
    if (!window.kakao || !kakao.maps) return;
    kakao.maps.load(function () {
      var pos = new kakao.maps.LatLng(PLACE.lat, PLACE.lng);
      var map = new kakao.maps.Map(canvas, { center: pos, level: 4 });

      new kakao.maps.Marker({ map: map, position: pos });

      var label = document.createElement('div');
      label.className = 'map-label';
      label.textContent = PLACE.name;
      new kakao.maps.CustomOverlay({ map: map, position: pos, content: label, yAnchor: 2.4 });

      // 확대·축소 버튼은 두고, 마우스 휠로는 확대되지 않게 (페이지 스크롤을 방해하지 않도록)
      map.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
      map.setZoomable(false);

      wrap.classList.add('is-ready');

      var timer;
      window.addEventListener('resize', function () {
        clearTimeout(timer);
        timer = setTimeout(function () { map.relayout(); map.setCenter(pos); }, 150);
      });
    });
  };
  // 불러오지 못하면 그림 지도가 그대로 남아 있음
  document.head.appendChild(sdk);
})();
