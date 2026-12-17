# 플레인홈 PLAINHOME

전문직(법률·세무·의료)을 위한 홈페이지 제작 회사, 플레인홈의 회사 홈페이지입니다.

- 주소(예정): plainhomeweb.com
- 구성: 정적 사이트 (HTML · CSS · JS, 빌드 과정 없음)
- 미리보기: `index.html`을 브라우저로 열면 됩니다.

## 폴더 구조

```
index.html          메인 페이지 (한 페이지 구성)
css/style.css       디자인 (색상 변수는 맨 위 :root에 모여 있음)
js/main.js          메뉴 · 스크롤 효과
assets/             로고 아이콘, 사진
work/               작업사례 샘플 사이트 (가상의 업체, 상단에 샘플 안내 띠)
  seoyun-law/       서윤 법률사무소
  baron-tax/        바른 세무회계
  hanul-clinic/     하늘 내과의원
```

## 색상

| 이름 | 값 | 용도 |
|---|---|---|
| 맑은 블루 | `#2B7BF2` | 메인 색: 버튼, 강조, 상담 영역 배경 |
| 하늘 | `#F4F8FE` | 섹션 배경 (흰색과 번갈아) |
| 잉크 | `#14243D` | 글자, 푸터 |
| 골드 | `#E3A548` | 작은 포인트 (로고 점, 리본) |

색은 `css/style.css` 맨 위 `:root`에서 한 번에 바꿀 수 있습니다.

## 가상 정보 (실제 정보로 바꿔야 함)

지금 들어 있는 연락처·사업자 정보는 실제와 겹치지 않게 만든 가상 정보입니다.

- 전화 `010-0482-7315`: 010-0으로 시작하는 번호는 일반 가입자에게 배정되지 않는 구간
- 사업자등록번호 `206-27-48152`: 검증 숫자를 일부러 틀리게 만든 번호 (실제 사업자와 겹치지 않음)
- 대표 `한서진`, 주소 `서울 성동구 성수동`, 카카오톡 채널 `@플레인홈`, 이메일 `hello@plainhomeweb.com`

## 온라인 상담 신청 양식

`js/main.js` 위쪽의 `INQUIRY_ENDPOINT` 한 줄만 채우면 문의가 메일로 옵니다.
비어 있는 동안에는 전송하지 않고 "연결 준비 중" 안내만 보여 줍니다.

- FormSubmit(무료, 가입 없음): `https://formsubmit.co/ajax/받을이메일주소`
- 처음 한 번, 그 메일함으로 오는 확인 메일의 버튼을 눌러야 전달이 시작됩니다.

## 그 밖에 정해야 할 것

- 가격 (79만원 · 149만원), "2주 · 1년 무상 유지보수" 같은 조건
- 작업사례의 샘플 3개는 가상의 업체입니다. 실제 고객 사례가 생기면 교체하세요.

## 사진 출처

Unsplash 무료 라이선스 사진 (상업적 사용 가능)
- `assets/img/art-curves.jpg` — photo-1518005020951-eccb494ad742 (첫 화면 아치 사진)
- `assets/img/art-geometry.jpg` — photo-1487958449943-2429e8be8625
- `assets/img/art-interior.jpg` — photo-1519710164239-da123dc03ef4
- `assets/img/art-lake.jpg` — photo-1497436072909-60f360e1d4b1
- `assets/img/about-workspace.jpg` — photo-1497215728101-856f4ea42174

## 도메인(plainhomeweb.com) 연결할 때 바꿀 곳

지금은 `https://sh103.github.io/plainhome/` 주소 기준으로 적혀 있습니다.

- `index.html` 위쪽: canonical, og:url, og:image, 회사 정보(JSON-LD) 주소
- `sitemap.xml`: 주소
- `404.html`: `/plainhome/` 로 시작하는 경로 → `/` 로

링크 미리보기 이미지(`assets/og-image.png`, 1200×630)는 카카오톡·문자·SNS로 링크를 보낼 때 보입니다.

샘플 사이트 사진 (`work/img/`) — Openverse에서 찾은 CC0(저작권 표시 의무 없음) 사진
- `work/img/law-hero.webp` — cc0, https://www.rawpixel.com/image/430777/free-photo-image-conference-room-meeting-business-people
- `work/img/law-consult.jpg` — cc0, https://stocksnap.io/photo/work-business-WQ2JMRIIQB
- `work/img/tax-hero.webp` — cc0, https://www.rawpixel.com/image/6112785/photo-image-public-domain-laptop-calculator
- `work/img/tax-notes.webp` — cc0, https://www.rawpixel.com/image/5916855/woman-writing-notepad
- `work/img/tax-calc.jpg` — cc0, https://stocksnap.io/photo/calculator-numbers-Y2GUBQIPXD
- `work/img/clinic-room.webp` — cc0, https://www.rawpixel.com/image/9657895/image-public-domain-hospital-door
- `work/img/clinic-doctor.webp` — cc0, https://www.rawpixel.com/image/5903891/photo-image-public-domain-green-pen

작업사례 카드 이미지(`work/thumbs/`)는 샘플 사이트 첫 화면을 찍은 것입니다. 샘플을 고치면 다시 찍어야 합니다.
