#!/usr/bin/env node
// Сборка одного файла программы эксперта (engine/expert.html со всеми скриптами внутри) для врачебной приёмки:
// врач скачивает один файл и открывает его без сети. Скрипты встраиваются без изменений; CSP разрешает только
// эти встроенные скрипты (по sha256), сеть по-прежнему запрещена.
//   node engine/test/tools/build-standalone.js            → dist/antidefect-expert.html
//   node engine/test/tools/build-standalone.js --check    → ошибка, если файл устарел
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '../../..'), ENG = path.join(ROOT, 'engine');
const OUT = path.join(ROOT, 'dist/antidefect-expert.html');

function build() {
  let html = fs.readFileSync(path.join(ENG, 'expert.html'), 'utf8');
  const hashes = [];
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (all, src) => {
    const code = fs.readFileSync(path.join(ENG, src), 'utf8').replace(/<\/script/gi, '<\\/script');
    hashes.push("'sha256-" + crypto.createHash('sha256').update(code, 'utf8').digest('base64') + "'");
    return `<script>${code}</script>`;
  });
  if (/<script src=/.test(html) || !hashes.length) throw new Error('не все скрипты встроены');
  // Значок приложения (ярлык Edge/Chrome, вкладка) добавляется только в собранный файл и только как data::
  // CSP разрешает картинки лишь data:, а ссылка на файл в engine/expert.html дала бы ошибку CSP в консоли.
  const ICONS = [['icon', 32, 'favicon-32.png'], ['icon', 192, 'icon-192.png'], ['icon', 512, 'icon-512.png'], ['apple-touch-icon', 180, 'apple-touch-icon.png']];
  const links = ICONS.map(([rel, n, f]) => `<link rel="${rel}" type="image/png" sizes="${n}x${n}" href="data:image/png;base64,`
    + fs.readFileSync(path.join(ENG, 'icons', f)).toString('base64') + '">').join('\n');
  const noIcon = html;
  html = html.replace(/(<title>[^<]*<\/title>\n)/, (t) => t + links + '\n');
  if (html === noIcon) throw new Error('значок не встроен: <title> не найден');
  const before = html;
  html = html.replace(/script-src 'self' file:;/, `script-src ${hashes.join(' ')};`);
  if (html === before) throw new Error('CSP script-src не найден');
  return html;
}

const html = build();
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : null;
  if (cur !== html) { console.error('dist/antidefect-expert.html устарел: node engine/test/tools/build-standalone.js'); process.exit(1); }
  console.log('dist/antidefect-expert.html актуален');
} else {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, html);
  console.log('собран', path.relative(ROOT, OUT), Math.round(html.length / 1024) + ' КБ');
}
