# 플레인홈 PLAINHOME

전문직(법률·세무·의료)을 위한 홈페이지 제작 회사, 플레인홈의 회사 홈페이지입니다.

- 주소(예정): plainhomeweb.com
- 구성: 정적 사이트 (HTML · CSS · JS). 메뉴마다 페이지가 따로 있습니다.
- 미리보기: `index.html`을 브라우저로 열면 됩니다.

## 폴더 구조

```
index.html          홈 (첫 화면 · 메뉴 바로가기 · 갤러리)
work.html           작업사례
services.html       서비스 · 진행 순서
pricing.html        가격
about.html          회사소개
contact.html        상담 신청 (연락처 · 문의 양식)
  ↑ 이 6개 파일은 _src에서 만들어지는 결과물입니다. 직접 고치지 마세요.
_src/layout.html    모든 페이지 공통: 위쪽 메뉴, 아래쪽 푸터, 오른쪽 아래 연락 아이콘
_src/pages/*.html   페이지별 내용 (맨 위 줄에 페이지 제목·설명)
_src/build.js       페이지 만들기: node _src/build.js
css/style.css       디자인 (색상 변수는 맨 위 :root에 모여 있음)
js/main.js          메뉴 · 스크롤 효과 · 문의 양식
pay/                온라인 결제 (토스페이먼츠)
assets/             로고 아이콘, 사진
work/               작업사례 샘플 사이트 (가상의 업체, 상단에 샘플 안내 띠)
  seoyun-law/       서윤 법률사무소
  baron-tax/        바른 세무회계
  hanul-clinic/     하늘 내과의원
```

## 페이지 고치는 법

1. 연락처나 메뉴처럼 모든 페이지에 나오는 내용은 `_src/layout.html`에서, 한 페이지에만 나오는 내용은 `_src/pages/페이지.html`에서 고칩니다.
2. 이 폴더에서 `node _src/build.js`를 실행합니다. 6개 페이지와 `sitemap.xml`이 새로 만들어집니다.
3. 커밋하고 푸시하면 사이트에 반영됩니다.

예전 주소(`index.html#pricing` 등)로 들어오면 새 페이지(`pricing.html`)로 자동으로 옮겨 갑니다.

## 색상

| 이름 | 값 | 용도 |
|---|---|---|
| 맑은 블루 | `#2B7BF2` | 메인 색: 버튼, 링크, 강조 |
| 코랄 | `#F2795A` | 포인트 색: 작은 제목, 샘플 화면, 원 장식 |
| 잉크 | `#14243D` | 글자, 푸터 |
| 배경 | 연한 파랑 ↔ 연한 분홍 | 페이지 전체에 경계 없이 흐르는 그라데이션 (`body` 배경) |

영업 자료(`plainhome-kit/sales`)도 같은 파랑·코랄로 맞춰 두었습니다.

색은 `css/style.css` 맨 위 `:root`에서 한 번에 바꿀 수 있습니다.

## 가상 정보 (실제 정보로 바꿔야 함)

지금 들어 있는 연락처·사업자 정보는 실제와 겹치지 않게 만든 가상 정보입니다.

- 전화 `010-0482-7315`: 010-0으로 시작하는 번호는 일반 가입자에게 배정되지 않는 구간
- 사업자등록번호 `206-27-48152`: 검증 숫자를 일부러 틀리게 만든 번호 (실제 사업자와 겹치지 않음)
- 대표 `한서진`, 주소 `서울 성동구 성수동`, 카카오톡 채널 `@플레인홈`, 이메일 `hello@plainhomeweb.com`

## 온라인 상담 신청 양식

상담 신청(`contact.html`)은 Supabase의 `inquiries` 표에 저장됩니다.

- 확인: Supabase → plainhome 프로젝트 → Table Editor → **inquiries**
- 로그인한 회원이 보내면 `customer_id`에 그 회원이 연결되고, 비회원이면 비어 있습니다.
- `status`(접수 → 연락함 → 상담완료 → 계약 / 보류)와 `memo`는 대표님이 표에서 직접 바꿔 가며 관리하면 됩니다. 고객은 이 두 칸을 못 건드립니다.
- 방문자는 보내기만 할 수 있고, 남이 보낸 내용은 볼 수 없습니다.
- 표 설계도: `supabase/migrations/20261217010000_create_inquiries.sql`
- 아직 새 신청이 들어와도 알림 메일은 오지 않습니다. (나중에 서버 기능으로 추가 예정)

## 데이터베이스 표 한눈에 보기

| 표 | 들어가는 것 | 만들어지는 때 |
|---|---|---|
| `auth.users` (Supabase 관리) | 로그인 정보: 아이디(이메일), 암호화된 비밀번호 | 회원가입 |
| `customers` | 회원 정보: 이름, 전화, 사무소명, 주소, 동의 기록 | 회원가입 (자동) |
| `inquiries` | 상담 신청 내용 | 상담 신청 양식 제출 |
| `quotes` | 견적서: 견적번호, 합계, 계약금, 잔금(자동 계산), 상태 | 관리자 화면에서 작성 |
| `payments` | 토스페이먼츠 결제 기록 (계약금 · 잔금), 5년 보관 | 결제 승인 서버 (Edge Function `pay`) |
| `admins` | 관리자 명단 (여기 있는 계정만 관리자 화면 사용) | SQL로만 추가 |
| `customer_notes` | 회원별 관리 기록 (통화 내용 등), 회원에게 안 보임 | 관리자 화면에서 작성 |

- 견적 · 결제는 고객이 쓰거나 고칠 수 없고, 회원은 자기 것만 볼 수 있습니다.
- 결제 링크는 `pay/?q=견적번호&t=비밀코드&kind=계약금` 모양이고 금액이 들어 있지 않습니다. 금액은 결제 승인 서버(`supabase/functions/pay`)가 `quotes`에서 가져와 정하고, 토스에서 돌아온 뒤 다시 맞춰 본 다음 승인합니다.
- 토스 시크릿 키는 Supabase → Edge Functions → Secrets의 `TOSS_SECRET_KEY`. 비어 있으면 토스 문서 공개 테스트 키를 씁니다(실제 돈 안 오감). 실제 결제 때는 `live_gsk_` 키를 넣고 `pay/pay.js`의 클라이언트 키도 `live_gck_`로 바꿉니다.
- 표 설계도: `supabase/migrations/` 폴더의 .sql 파일들

## 관리자 화면 (`/admin/`)

- 주소: https://sh103.github.io/plainhome/admin/ (메뉴·검색엔진에 안 나옴)
- 관리자는 **회원이 아닙니다.** 회원가입 없이 따로 만든 관리자 계정으로 들어가고, `customers` 표에도 들어가지 않습니다.
- 아이디는 `admin` (실제로는 `admin@plainhome.test`, 메일이 가지 않는 주소). 비밀번호는 화면 오른쪽 위 "비밀번호 변경"에서 바꿉니다.
- 비밀번호를 잊으면 메일로 찾을 수 없으니 Supabase SQL로 다시 정해야 합니다.
- 할 수 있는 일: 상담 신청 상태·메모 관리, 회원 연락처 수정·관리 기록·엑셀 내려받기, 견적 작성(결제 링크 자동 생성), 결제 기록 보기
- 관리자 화면 코드는 공개돼 있지만, 데이터는 데이터베이스(RLS)가 `admins` 표에 있는 계정에게만 내줍니다.
- 회원 로그인과 로그인 정보를 따로 보관하므로, 같은 브라우저에서 회원 화면과 섞이지 않습니다.

## 그 밖에 정해야 할 것

- 가격 (79만원 · 149만원), "2주 · 1년 무상 유지보수" 같은 조건
- 작업사례의 샘플 3개는 가상의 업체입니다. 실제 고객 사례가 생기면 교체하세요.

## 사진 출처

Unsplash 무료 라이선스 사진 (상업적 사용 가능)
- `assets/img/art-tree.jpg` — photo-1502082553048-f009c37129b9 (첫 화면 아치 사진)
- `assets/img/art-geometry.jpg` — photo-1487958449943-2429e8be8625
- `assets/img/art-interior.jpg` — photo-1519710164239-da123dc03ef4
- `assets/img/art-lake.jpg` — photo-1497436072909-60f360e1d4b1
- `assets/img/about-workspace.jpg` — photo-1497215728101-856f4ea42174

## 온라인 결제 (토스페이먼츠)

`pay/` 폴더가 결제 페이지입니다. 고객에게 아래처럼 링크를 보내면 견적번호와 금액이 미리 채워집니다.

```
https://sh103.github.io/plainhome/pay/?quote=PH-20261217-01&amount=819500&type=계약금&name=서윤법률사무소
```

- **지금은 테스트 모드입니다.** `pay/pay.js`의 `TOSS_CLIENT_KEY`는 토스페이먼츠 문서에 공개된 테스트 키라, 카드 정보를 넣어도 실제로 돈이 빠져나가지 않습니다.
- **실제 결제를 받으려면 세 가지가 더 필요합니다.**
  1. 사업자등록 후 토스페이먼츠 전자결제 신청 → 심사 통과 후 실제 키 발급
     - 심사 때 홈페이지에 사업자 정보, 상품·가격, 환불 규정이 보여야 합니다.
  2. 결제 승인 서버: 결제 후 서버가 시크릿 키로 결제 승인 API를 불러야 결제가 끝납니다.
     - 시크릿 키는 홈페이지 파일에 넣으면 안 됩니다. Supabase Edge Function 같은 서버에 둡니다.
     - 서버 주소를 `pay/success.html`의 `CONFIRM_ENDPOINT`에 적습니다.
  3. 금액 검증: 승인 서버가 견적번호별 금액을 저장해 두고, 결제된 금액과 같은지 확인해야 합니다. 링크의 금액은 고객이 고칠 수 있기 때문입니다.
- `pay/` 페이지는 검색에 나오지 않도록(`noindex`) 해 두었습니다.

## 도메인(plainhomeweb.com) 연결할 때 바꿀 곳

지금은 `https://sh103.github.io/plainhome/` 주소 기준으로 적혀 있습니다.

- `_src/layout.html` 위쪽: og:image, 회사 정보(JSON-LD) 주소
- `_src/build.js`의 `SITE_URL`: 바꾼 뒤 `node _src/build.js` 실행 (각 페이지 주소와 `sitemap.xml`이 함께 바뀜)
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

## 회원(고객) 정보 — Supabase

- 프로젝트: `plainhome` 조직의 `plainhome` 프로젝트 (서울 지역, 무료 요금제)
- 표 설계도: `supabase/migrations/20261217000000_create_customers.sql` (이미 Supabase에 적용됨)
- `customers` 표 순서: 아이디(이메일) · 이름 · 전화번호 · 사무소명 · 우편번호/주소/상세주소 · 약관/개인정보 동의 시각 · 마케팅 동의 · 가입일 · 수정일
- 비밀번호는 표에 없습니다. Supabase 로그인 기능이 암호화해 따로 보관합니다.
- 고객은 자기 정보만 보고 고칠 수 있고, 아이디·동의 시각·가입일은 고칠 수 없습니다.

### 회원 화면

- `signup.html` 회원가입 · `login.html` 로그인(비밀번호 찾기 포함) · `mypage.html` 내 정보(정보 수정 · 비밀번호 변경 · 로그아웃)
- `privacy.html` 개인정보처리방침 · `terms.html` 이용약관 (회원을 받으려면 꼭 있어야 하는 페이지, 푸터에 연결)
- 코드: `js/auth.js` (Supabase 주소와 공개용 키가 들어 있음. service_role/secret 키는 절대 넣지 말 것)
- 회원 탈퇴는 아직 화면에서 못 합니다. 요청이 오면 Supabase → Authentication → Users에서 그 회원을 지우면 고객 정보도 함께 지워집니다.

### Supabase에서 한 번 해 둘 설정 (Authentication → URL Configuration)

- **Site URL**: `https://sh103.github.io/plainhome/`
- **Redirect URLs**에 추가: `https://sh103.github.io/plainhome/**`
- 이걸 안 하면 인증 메일·비밀번호 재설정 메일의 링크가 엉뚱한 주소(localhost)로 갑니다.
- 도메인을 사면 그 주소도 똑같이 추가하세요.

### 실제 고객을 받기 전에

- Supabase 기본 메일 발송은 시간당 몇 통으로 제한됩니다. 실제 운영 전에는 메일 발송 서비스(SMTP, 예: Resend)를 연결하세요.
  (Authentication → Emails → SMTP Settings)
- 인증 메일 문구는 Authentication → Emails → Templates에서 한국어로 바꿀 수 있습니다.
- 개인정보처리방침 · 이용약관은 기본 틀입니다. 실제 사업자 정보로 바꾸고, 가능하면 전문가 검토를 받으세요.
