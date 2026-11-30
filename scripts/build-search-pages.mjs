import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const site = 'https://modeldiorama.vercel.app/';
const template = await readFile('dist/index.html', 'utf8');
const modelDir = 'src/models';
const files = (await readdir(modelDir)).filter((file) => file.endsWith('.json'));
const models = await Promise.all(files.map(async (file) => JSON.parse(await readFile(join(modelDir, file), 'utf8'))));
models.sort((a, b) => (a.year ?? Infinity) - (b.year ?? Infinity) || a.name.localeCompare(b.name, 'ko'));

const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

const homeTitle = '모델 디오라마 | 신경망·LLM 구조 3D 시각화';
const homeDescription = 'LeNet부터 Transformer, DeepSeek-V3까지 신경망 모델의 구조를 3D와 2D로 탐색하세요. 입력이 각 층을 지나는 과정과 양자화, 병렬 처리, LLM 서빙 기술을 그림으로 살펴볼 수 있습니다.';
const techDescription = '어텐션과 MoE, 양자화, 텐서·데이터·전문가 병렬 처리, KV 캐시와 추론 성능 지표를 움직이는 그림으로 살펴보세요.';
const urls = [];

async function writePage({ path, route, title, heading, description, body }) {
  const url = new URL(path, site).href;
  const home = '../'.repeat(path.split('/').filter(Boolean).length) || './';
  const schema = path ? {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: '모델 디오라마', item: site },
      { '@type': 'ListItem', position: 2, name: heading, item: url },
    ],
  } : {
    '@context': 'https://schema.org', '@type': 'WebSite',
    name: '모델 디오라마', alternateName: 'Model Diorama', url: site, inLanguage: 'ko',
  };
  const meta = [
    '<title>' + escape(title) + '</title>',
    '<meta name="description" content="' + escape(description) + '" />',
    '<link rel="canonical" href="' + url + '" />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:locale" content="ko_KR" />',
    '<meta property="og:site_name" content="모델 디오라마" />',
    '<meta property="og:title" content="' + escape(title) + '" />',
    '<meta property="og:description" content="' + escape(description) + '" />',
    '<meta property="og:url" content="' + url + '" />',
    '<meta property="og:image" content="' + site + 'diorama-preview.png" />',
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta property="og:image:alt" content="모델 디오라마 · 신경망 구조 시각화" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    '<script type="application/ld+json">' + JSON.stringify(schema).replace(/</g, '\\u003c') + '</script>',
  ].join('\n    ');
  const html = template
    .replace('<html lang="ko">', '<html lang="ko" data-atlas-route="' + route + '" data-atlas-home="' + home + '">')
    .replace(/(src|href)="\.\//g, '$1="' + home)
    .replace(/<title>.*?<\/title>/, () => meta)
    .replace('<div id="root"></div>', () => '<div id="root"><main><h1>' + escape(heading) + '</h1><p>' +
      escape(description) + '</p>' + body + '</main></div>');
  await mkdir(join('dist', path), { recursive: true });
  await writeFile(join('dist', path, 'index.html'), html);
  urls.push(url);
}

const list = models.map((m) => {
  if (!/^[a-z0-9-]+$/.test(m.id)) throw new Error('Invalid model ID: ' + m.id);
  return '<li><a href="models/' + m.id + '/">' + escape(m.name) + '</a> ' + escape(m.family ?? '') + '</li>';
}).join('\n');
await writePage({ path: '', route: '', title: homeTitle, heading: '모델 디오라마', description: homeDescription,
  body: '<h2>모델 구조</h2><ul>' + list + '</ul><a href="tech/">세부 기술</a>' });
await writePage({ path: 'tech/', route: 'tech', title: '양자화·병렬 처리·LLM 서빙 기술 | 모델 디오라마',
  heading: '신경망과 LLM 서빙 세부 기술', description: techDescription,
  body: '<a href="../">모델 구조 목록</a>' });
for (const m of models) {
  const details = [m.family, m.org, m.year && m.year + '년', m.params].filter(Boolean).map(escape).join(' · ');
  await writePage({ path: 'models/' + m.id + '/', route: m.id, title: m.name + ' 구조 시각화 | 모델 디오라마',
    heading: m.name, description: m.summary || m.name + ' 모델의 구조를 3D와 2D로 살펴보세요.',
    body: '<p>' + details + '</p><a href="../../">모델 구조 목록</a>' });
}
await writeFile('dist/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((url) => '  <url><loc>' + escape(url) + '</loc></url>').join('\n') + '\n</urlset>\n');

await writeFile('dist/robots.txt', 'User-agent: *\nAllow: /\n\nSitemap: ' + site + 'sitemap.xml\n');
