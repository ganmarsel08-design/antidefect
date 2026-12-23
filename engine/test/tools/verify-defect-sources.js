#!/usr/bin/env node
// Сверка цитат engine/defects/sources.js с текстами актов, полученными с adilet.zan.kz (сами тексты в репозиторий не кладём).
//   node engine/test/tools/verify-defect-sources.js <папка>   — в папке файлы <код акта>.json (ответ /api/documents/by-ngr/<код>)
// Проверяет: дословность каждой цитаты, номер и дату акта, дату последней редакции. Код 1 — любое расхождение.
'use strict';
const fs = require('fs'), path = require('path');
const { ACTS, SOURCES } = require('../../defects/sources.js');
const dir = process.argv[2];
if (!dir) { console.error('укажите папку с текстами актов'); process.exit(2); }
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', laquo: '«', raquo: '»', ndash: '–', mdash: '—' };
const plain = h => h.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
const norm = t => t.replace(/[«»“”"]/g, '"').replace(/[–—−]/g, '-').replace(/\s+/g, ' ').replace(/\s+([.,;:)])/g, '$1').trim();
const local = iso => { const d = new Date(new Date(iso).getTime() + 5 * 3600e3 + 3600e3); return [d.getUTCDate(), d.getUTCMonth() + 1].map(x => String(x).padStart(2, '0')).join('.') + '.' + d.getUTCFullYear(); };
let bad = 0; const text = {};
for (const [k, a] of Object.entries(ACTS)) {
  const f = path.join(dir, a.ngr + '.json');
  if (!fs.existsSync(f)) { console.log('НЕТ ФАЙЛА', a.ngr); bad++; continue; }
  const d = JSON.parse(fs.readFileSync(f, 'utf8')).document;
  text[k] = norm(plain(d.text_content));
  const num = s => s.replace(/[\s-]/g, '').toUpperCase();
  const ok = num(d.adoption_number) === num(a.number) && local(d.end_date) === a.edition && d.is_actual;
  console.log(ok ? 'ok  ' : 'FAIL', a.ngr, '№', d.adoption_number, 'редакция', local(d.end_date), ok ? '' : `(в реестре ${a.number}, ${a.edition})`);
  if (!ok) bad++;
}
let n = 0;
for (const [id, s] of Object.entries(SOURCES)) {
  if (!text[s.act]) continue;
  if (text[s.act].includes(norm(s.quote))) n++; else { bad++; console.log('ЦИТАТА НЕ НАЙДЕНА', id, '—', s.quote.slice(0, 90)); }
}
console.log(`цитат дословно: ${n} из ${Object.keys(SOURCES).length}; расхождений: ${bad}`);
process.exit(bad ? 1 : 0);
