// Стресс доз 02.12: «1 раз в N ч» и «мг/кг/доза» у гентамицина молча теряли интервал / дозу в мг/кг;
// «мг/кг/сут» (суточная доза) не переводится в разовую — предупреждение вместо молчаливого пропуска.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const run = v => X.extract('02.03.2026 08:00 — назначено: ' + v + '.', { tz: '+05:00' });
const val = (r, f) => (r.candidates.find(c => c.field === f) || {}).value;

test('«1 раз в 36 ч» и «каждые 36 ч» дают одинаковый интервал', () => {
  for (const v of ['гентамицин 5 мг (5 мг/кг) в/в 1 раз в 36 ч', 'гентамицин 5 мг (5 мг/кг) в/в каждые 36 ч']) {
    const r = run(v);
    assert.equal(val(r, 'gentamicin_interval_h'), 36, v);
    assert.equal(val(r, 'gentamicin_initial_dose_mg_kg'), 5, v);
  }
});
test('«мг/кг/доза» — разовая доза в мг/кг извлекается', () => {
  const r = run('гентамицин 4,5 мг (4,5 мг/кг/доза) в/в каждые 36 ч');
  assert.equal(val(r, 'gentamicin_initial_dose_mg_kg'), 4.5);
  assert.equal(val(r, 'gentamicin_dose_mg'), 4.5);
});
test('«мг/кг/сут» — доза не извлекается, есть предупреждение', () => {
  const r = run('гентамицин 5 мг/кг/сут в/в');
  assert.equal(val(r, 'gentamicin_initial_dose_mg_kg'), undefined);
  assert.ok(r.warnings.some(w => /суточная доза .* не переводится в разовую/.test(w)));
  assert.ok(!run('гентамицин 5 мг (5 мг/кг) в/в каждые 36 ч').warnings.some(w => /суточная/.test(w)));
});
