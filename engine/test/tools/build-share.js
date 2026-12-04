#!/usr/bin/env node
// Версия для тестирования коллегами по общей ссылке (04.12.2026, просьба владельца).
// Берёт dist/antidefect-expert.html без изменения скриптов (CSP-хэши остаются верными) и добавляет
// на видное место пометку «тестовая версия» и запрет вводить реальные данные пациентов.
//   node engine/test/tools/build-share.js          → dist/share/antidefect-test.html
//   node engine/test/tools/build-share.js --check  → ошибка, если файл устарел или пометок нет
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../..');
const SRC = path.join(ROOT, 'dist/antidefect-expert.html');
const OUT = path.join(ROOT, 'dist/share/antidefect-test.html');

const BANNER = '<div id="share-warning" role="alert" style="background:#b91c1c;color:#fff;padding:10px 20px;font-size:14px;line-height:1.45">'
  + '<b>ТЕСТОВАЯ ВЕРСИЯ для коллег.</b> Программа даёт подсказку, решение всегда за врачом. '
  + '<b>Не вводите реальные данные пациентов</b> (ФИО, ИИН, номера историй и т.п.) — проверяйте на синтетических примерах из списка или на вымышленном тексте. '
  + 'Программа работает только в вашем браузере: сетевые запросы запрещены политикой безопасности страницы, введённый текст никуда не отправляется и не сохраняется.'
  + '</div>';

function build() {
  let html = fs.readFileSync(SRC, 'utf8');
  const steps = [
    [/<title>[^<]*<\/title>/, '<title>Антидефект — ТЕСТОВАЯ ВЕРСИЯ (подсказка, решение за врачом)</title>'],
    [/<span>пилот · реальные истории — только на этом компьютере, без сети<\/span>/, '<span>тестовая версия · только синтетические данные</span>'],
    [/<body>\n/, '<body>\n' + BANNER + '\n'],
  ];
  for (const [re, rep] of steps) {
    const before = html;
    html = html.replace(re, rep);
    if (html === before) throw new Error('не найдено место для вставки: ' + re);
  }
  if (!/connect-src 'none'/.test(html) || !/default-src 'none'/.test(html)) throw new Error('CSP без запрета сети');
  return html;
}

const html = build();
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : null;
  if (cur !== html) { console.error('dist/share/antidefect-test.html устарел: node engine/test/tools/build-share.js'); process.exit(1); }
  console.log('dist/share/antidefect-test.html актуален');
} else {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, html);
  console.log('собран', path.relative(ROOT, OUT), Math.round(html.length / 1024) + ' КБ');
}
