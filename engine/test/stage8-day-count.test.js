// Счёт суток жизни (решение владельца 01.12.2026, карточка «Обе трактовки»): после обновления Дамумеда день рождения —
// 1-е сутки жизни. «N суток» может означать N полных суток или N−1; если полосы таблицы гентамицина (стр. 18)
// по двум прочтениям различаются — предупреждение «граница, проверьте вручную». Движок, пороги и эталоны не меняются.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const RP = require('../expert-report.js');
const D = require('../derive.js');
const w = (ga, p) => RP.dayCountWarning({ gestational_age_weeks: ga, postnatal_age_days: p }, D);

test('граница 7/8 суток (30–34 нед) и 28/29 суток (≤29 нед) — предупреждение', () => {
  for (const [ga, p] of [[32, 8], [30, 8], [34, 8], [32, 7], [27, 8], [27, 29], [27, 28]]) assert.ok(w(ga, p), `${ga} нед, ${p} сут`);
  assert.match(w(32, 8), /полных суток 7/);
  assert.match(w(32, 8), /Граница — проверьте вручную/);
});
test('внутри полосы — без предупреждения', () => {
  for (const [ga, p] of [[32, 3], [32, 6], [32, 12], [27, 5], [27, 20], [38, 1], [38, 8], [41, 30]]) assert.equal(w(ga, p), null, `${ga} нед, ${p} сут`);
});
test('день рождения и неполные данные — без предупреждения', () => {
  assert.equal(w(32, 0), null);
  assert.equal(RP.dayCountWarning({ gestational_age_weeks: 32 }, D), null);
  assert.equal(RP.dayCountWarning({ postnatal_age_days: 8 }, D), null);
  assert.equal(RP.dayCountWarning(null, D), null);
  assert.equal(RP.dayCountWarning({ gestational_age_weeks: 32, postnatal_age_days: 8 }, null), null);
});
test('пороги таблицы не изменены: прочтение как есть совпадает с derive', () => {
  assert.deepEqual(D.gentamicinTableRows(32, 8).rows.map(r => [r.dose, r.interval]), [[4, 24]]);
  assert.deepEqual(D.gentamicinTableRows(32, 7).rows.map(r => [r.dose, r.interval]), [[4.5, 36], [4, 24]]);
});
test('отчёт: предупреждение выводится в выгрузке', () => {
  const st = { complete: true, source_complete: true, time_warnings: [], decided: 1, total: 1, pending: 0 };
  const html = RP.buildReport({ view: { shown: [], rules: [], ui_warnings: [] }, built: { completeness: st, case: { data: { gestational_age_weeks: 32, postnatal_age_days: 8 } } },
    journal: [], documentId: 'т', tz: '+05:00', text: '', comments: {}, justifications: {}, generatedAt: 'т', derive: D });
  assert.match(html, /СЧЁТ СУТОК ЖИЗНИ/);
  const html2 = RP.buildReport({ view: { shown: [], rules: [], ui_warnings: [] }, built: { completeness: st, case: { data: { gestational_age_weeks: 32, postnatal_age_days: 3 } } },
    journal: [], documentId: 'т', tz: '+05:00', text: '', comments: {}, justifications: {}, generatedAt: 'т', derive: D });
  assert.doesNotMatch(html2, /СЧЁТ СУТОК ЖИЗНИ/);
});
