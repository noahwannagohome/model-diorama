// dist/ 빌드 결과를 Artifact 게시용 조각 페이지로 묶는다.
// 결과: artifact/model-diorama.html (+ dist/app.js 를 함께 게시)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const css = readFileSync('dist/index.css', 'utf8');
const page = `<title>모델 디오라마 · Model Diorama</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans+KR:wght@300;400;500;600&family=Instrument+Serif&family=Noto+Serif+KR:wght@300;400&display=swap">
<style>
${css}
</style>
<div id="root"></div>
<script type="module" src="app.js"></script>
`;
mkdirSync('artifact', { recursive: true });
writeFileSync('artifact/model-diorama.html', page);
console.log('artifact/model-diorama.html', (page.length / 1024).toFixed(1) + ' KB');
