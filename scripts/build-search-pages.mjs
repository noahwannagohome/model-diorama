import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// 한국어 페이지는 사이트 맨 위에, 영어 페이지는 en/ 아래에 같은 구조로 만든다.
const site = 'https://noahwannagohome.github.io/model-atlas/';
const template = await readFile('dist/index.html', 'utf8');
const modelDir = 'src/models';
const files = (await readdir(modelDir)).filter((file) => file.endsWith('.json'));
const models = await Promise.all(files.map(async (file) => {
  const ko = JSON.parse(await readFile(join(modelDir, file), 'utf8'));
  const enPath = join(modelDir, 'en', file);
  // 목록과 설명에 쓰는 최상위 글자만 영어 번역으로 덮는다
  const en = existsSync(enPath) ? { ...ko, ...JSON.parse(await readFile(enPath, 'utf8')) } : ko;
  return { ko, en };
}));
models.sort((a, b) => (a.ko.year ?? Infinity) - (b.ko.year ?? Infinity) || a.ko.name.localeCompare(b.ko.name, 'ko'));

const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

const TEXT = {
  ko: {
    locale: 'ko_KR',
    siteName: '모델 아틀라스',
    homeTitle: '모델 아틀라스 | 신경망·LLM 구조 3D 시각화',
    homeDescription: 'LeNet부터 Transformer, DeepSeek-V3까지 신경망 모델의 구조를 3D와 2D로 탐색하세요. 입력이 각 층을 지나는 과정과 양자화, 병렬 처리, LLM 서빙 기술을 그림으로 살펴볼 수 있습니다.',
    techTitle: '양자화·병렬 처리·LLM 서빙 기술 | 모델 아틀라스',
    techHeading: '신경망과 LLM 서빙 세부 기술',
    techDescription: '어텐션과 MoE, 양자화, 텐서·데이터·전문가 병렬 처리, KV 캐시와 추론 성능 지표를 움직이는 그림으로 살펴보세요.',
    modelsHeading: '모델 구조',
    techLink: '세부 기술',
    backLink: '모델 구조 목록',
    year: (y) => y + '년',
    modelTitle: (name) => name + ' 구조 시각화 | 모델 아틀라스',
    modelFallback: (name) => name + ' 모델의 구조를 3D와 2D로 살펴보세요.',
  },
  en: {
    locale: 'en_US',
    siteName: 'Model Atlas',
    homeTitle: 'Model Atlas | 3D visualization of neural network and LLM architectures',
    homeDescription: 'Explore neural network architectures from LeNet to Transformer and DeepSeek-V3 in 3D and 2D. Watch an input pass through each layer, and see quantization, parallelism and LLM serving techniques illustrated.',
    techTitle: 'Quantization, parallelism and LLM serving techniques | Model Atlas',
    techHeading: 'Techniques for neural networks and LLM serving',
    techDescription: 'Animated diagrams of attention and MoE, quantization, tensor/data/expert parallelism, the KV cache and inference performance metrics.',
    modelsHeading: 'Model architectures',
    techLink: 'Techniques',
    backLink: 'All models',
    year: (y) => String(y),
    modelTitle: (name) => name + ' architecture visualization | Model Atlas',
    modelFallback: (name) => 'Explore the architecture of ' + name + ' in 3D and 2D.',
  },
};

const urls = [];
const depth = (path) => path.split('/').filter(Boolean).length;

async function writePage({ lang, path, route, title, heading, description, body }) {
  const t = TEXT[lang];
  const prefix = lang === 'en' ? 'en/' : '';
  const full = prefix + path;
  const url = new URL(full, site).href;
  const root = '../'.repeat(depth(full)) || './';
  const home = '../'.repeat(depth(path)) || './';
  const alt = (l) => new URL((l === 'en' ? 'en/' : '') + path, site).href;
  const meta = [
    '<title>' + escape(title) + '</title>',
    '<meta name="description" content="' + escape(description) + '" />',
    '<link rel="canonical" href="' + url + '" />',
    '<link rel="alternate" hreflang="ko" href="' + alt('ko') + '" />',
    '<link rel="alternate" hreflang="en" href="' + alt('en') + '" />',
    '<link rel="alternate" hreflang="x-default" href="' + alt('ko') + '" />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:locale" content="' + t.locale + '" />',
    '<meta property="og:locale:alternate" content="' + (lang === 'en' ? TEXT.ko.locale : TEXT.en.locale) + '" />',
    '<meta property="og:site_name" content="' + t.siteName + '" />',
    '<meta property="og:title" content="' + escape(title) + '" />',
    '<meta property="og:description" content="' + escape(description) + '" />',
    '<meta property="og:url" content="' + url + '" />',
    '<meta name="twitter:card" content="summary" />',
  ].join('\n    ');
  const html = template
    .replace('<html lang="ko">', '<html lang="' + lang + '" data-atlas-lang="' + lang + '" data-atlas-route="' + route +
      '" data-atlas-home="' + home + '" data-atlas-root="' + root + '">')
    .replace(/(src|href)="\.\//g, '$1="' + root)
    .replace(/<title>.*?<\/title>/, () => meta)
    .replace('<div id="root"></div>', () => '<div id="root"><main><h1>' + escape(heading) + '</h1><p>' +
      escape(description) + '</p>' + body + '</main></div>');
  await mkdir(join('dist', full), { recursive: true });
  await writeFile(join('dist', full, 'index.html'), html);
  urls.push(url);
}

for (const lang of ['ko', 'en']) {
  const t = TEXT[lang];
  const list = models.map(({ [lang]: m }) => {
    if (!/^[a-z0-9-]+$/.test(m.id)) throw new Error('Invalid model ID: ' + m.id);
    return '<li><a href="models/' + m.id + '/">' + escape(m.name) + '</a> ' + escape(m.family ?? '') + '</li>';
  }).join('\n');
  await writePage({ lang, path: '', route: '', title: t.homeTitle, heading: t.siteName, description: t.homeDescription,
    body: '<h2>' + t.modelsHeading + '</h2><ul>' + list + '</ul><a href="tech/">' + t.techLink + '</a>' });
  await writePage({ lang, path: 'tech/', route: 'tech', title: t.techTitle, heading: t.techHeading,
    description: t.techDescription, body: '<a href="../">' + t.backLink + '</a>' });
  for (const { [lang]: m } of models) {
    const details = [m.family, m.org, m.year && t.year(m.year), m.params].filter(Boolean).map(escape).join(' · ');
    await writePage({ lang, path: 'models/' + m.id + '/', route: m.id, title: t.modelTitle(m.name),
      heading: m.name, description: m.summary || t.modelFallback(m.name),
      body: '<p>' + details + '</p><a href="../../">' + t.backLink + '</a>' });
  }
}
await writeFile('dist/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((url) => '  <url><loc>' + escape(url) + '</loc></url>').join('\n') + '\n</urlset>\n');
