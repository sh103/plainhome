/* =========================================================
   플레인홈 홈페이지 페이지 만들기
   - 공통 틀(메뉴·푸터): _src/layout.html
   - 페이지별 내용:      _src/pages/*.html
   - 실행: 이 폴더(homepage)에서  node _src/build.js
     → index.html, work.html, services.html, pricing.html, about.html, contact.html, sitemap.xml 이 새로 만들어집니다.
   - 만들어진 .html 파일을 직접 고치면 다음 실행 때 덮어써지니, 항상 _src 쪽을 고치세요.
   (_로 시작하는 폴더는 깃허브 페이지에 올라가지 않습니다)
   ========================================================= */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
// 도메인을 연결하면 이 주소만 바꾸고 다시 실행하세요.
const SITE_URL = 'https://sh103.github.io/plainhome/';
const BASE_TITLE = '플레인홈 PLAINHOME | 전문직을 위한 홈페이지 제작';
const BASE_DESC = '법률·세무·의료 전문가를 위한 단정하고 품격 있는 홈페이지. 플레인홈이 상담부터 제작, 관리까지 함께합니다.';
const ORDER = ['index', 'work', 'services', 'pricing', 'about', 'location', 'contact', 'login', 'signup', 'mypage', 'privacy', 'terms'];

const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const layout = fs.readFileSync(path.join(__dirname, 'layout.html'), 'utf8').replace(/\r\n/g, '\n');

const urls = [];
for (const name of ORDER) {
  const raw = fs.readFileSync(path.join(__dirname, 'pages', name + '.html'), 'utf8').replace(/\r\n/g, '\n');
  const m = raw.match(/^<!--\s*(\{[\s\S]*?\})\s*-->\n?/);
  if (!m) throw new Error(name + '.html 맨 위에 <!-- {"title":..., "desc":...} --> 줄이 필요합니다.');
  const meta = JSON.parse(m[1]);
  const content = raw.slice(m[0].length);
  const file = name + '.html';
  const url = name === 'index' ? SITE_URL : SITE_URL + file;
  urls.push(url);

  let out = layout
    .split('{{TITLE}}').join(esc(meta.title ? meta.title + ' | 플레인홈 PLAINHOME' : BASE_TITLE))
    .split('{{DESC}}').join(esc(meta.desc || BASE_DESC))
    .split('{{URL}}').join(url)
    .split('{{BODYCLASS}}').join(name === 'index' ? 'home' : 'sub-page page-' + name)
    .replace('{{CONTENT}}', () => content);

  // 지금 페이지의 메뉴에 표시 (버튼 모양 링크는 제외)
  out = out.split(`<a href="${file}">`).join(`<a href="${file}" class="active" aria-current="page">`);

  if (/\{\{[A-Z]+\}\}/.test(out)) throw new Error(name + ': 채워지지 않은 {{ }} 자리가 있습니다.');
  fs.writeFileSync(path.join(ROOT, file), out);
  console.log('만듦: ' + file);
}

const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map(u => `  <url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join('\n') +
  '\n</urlset>\n');
console.log('만듦: sitemap.xml');
