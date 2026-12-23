#!/usr/bin/env node
// Сборка программы проверки карты в один файл: врач открывает dist/antidefect.html без сети и без установки.
//   node engine/test/tools/build-check.js            → engine/check/samples.js, dist/antidefect.html
//   node engine/test/tools/build-check.js --check    → ошибка, если собранное устарело
// Примеры берутся из вымышленных карт набора (fixtures/defects), в них внесены известные дефекты.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '../../..'), ENG = path.join(ROOT, 'engine'), FIX = path.join(ENG, 'test/fixtures/defects');
const SAMPLES = path.join(ENG, 'check/samples.js'), OUT = path.join(ROOT, 'dist/antidefect.html');
const SETS = [
  { name: 'Вымышленная карта: новорождённый', base: 'neo-ru', cards: ['DOS-01b', 'CON-01a', 'VAL-01a', 'LAB-01a', 'DX-05a', 'NEO-02a'] },
  { name: 'Вымышленная карта: терапия', base: 'ther-ru', cards: ['REC-04a', 'DX-03a', 'DOS-08b', 'LAB-02b', 'FMT-01b'] },
];
function samples() {
  const cards = JSON.parse(fs.readFileSync(path.join(FIX, 'mutations.json'), 'utf8'));
  const list = SETS.map(s => {
    let t = fs.readFileSync(path.join(FIX, 'clean', s.base + '.txt'), 'utf8');
    for (const id of s.cards) { const c = cards.find(x => x.id === id); if (!c || c.base !== s.base) throw new Error('нет карточки ' + id); for (const e of c.edits) { if (!t.includes(e.find)) throw new Error('не найден фрагмент: ' + id); t = t.replace(e.find, () => e.replace); } }
    return { name: s.name, text: t };
  });
  return '/* Собрано engine/test/tools/build-check.js из вымышленных карт. Не править вручную. */\n(function (root, v) { if (typeof module === \'object\' && module.exports) module.exports = v; else root.CheckSamples = v; }(typeof self !== \'undefined\' ? self : this, ' + JSON.stringify(list, null, 1) + '));\n';
}
function page(sampleCode) {
  let html = fs.readFileSync(path.join(ENG, 'check.html'), 'utf8'); const hashes = [];
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (all, src) => {
    const code = (src === 'check/samples.js' ? sampleCode : fs.readFileSync(path.join(ENG, src), 'utf8')).replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
    hashes.push("'sha256-" + crypto.createHash('sha256').update(code, 'utf8').digest('base64') + "'"); return `<script>${code}</script>`;
  });
  if (/<script src=/.test(html) || !hashes.length) throw new Error('не все скрипты встроены');
  const icon = [['icon', 32, 'favicon-32.png'], ['icon', 192, 'icon-192.png'], ['apple-touch-icon', 180, 'apple-touch-icon.png']].map(([rel, n, f]) => `<link rel="${rel}" type="image/png" sizes="${n}x${n}" href="data:image/png;base64,${fs.readFileSync(path.join(ENG, 'icons', f)).toString('base64')}">`).join('\n');
  const a = html; html = html.replace(/(<title>[^<]*<\/title>\n)/, t => t + icon + '\n'); if (a === html) throw new Error('<title> не найден');
  const b = html; html = html.replace(/script-src 'self' file:;/, () => `script-src ${hashes.join(' ')};`); if (b === html) throw new Error('CSP script-src не найден');
  return html;
}
const s = samples(), html = page(s), read = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
if (process.argv.includes('--check')) {
  const bad = [[SAMPLES, s], [OUT, html]].filter(([f, v]) => read(f) !== v).map(([f]) => path.relative(ROOT, f));
  if (bad.length) { console.error('устарело: ' + bad.join(', ') + ' — выполните node engine/test/tools/build-check.js'); process.exit(1); }
  console.log('dist/antidefect.html актуален');
} else { fs.writeFileSync(SAMPLES, s); fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, html); console.log('собран', path.relative(ROOT, OUT), Math.round(Buffer.byteLength(html) / 1024) + ' КБ'); }
