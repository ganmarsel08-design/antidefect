// Стресс 02.12: формы записи газов крови и изменений ИВЛ. Явно артериальные формы извлекаются; нераспознанные
// (кПа, mmHg, другой порядок, %, «→») дают предупреждение о неполном прочтении, а не молчаливый пропуск.
// Неартериальные пробы, как и раньше, не дают ни значения, ни предупреждения.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const run = v => X.extract('02.03.2026 08:00 — ' + v, { tz: '+05:00' });
const gas = v => run(v).candidates.filter(c => c.field === 'blood_gases').map(c => c.value);
const vent = v => run(v).candidates.filter(c => c.field === 'vent_changes').map(c => c.value);
const G = [{ drawn_at: '2026-03-02T08:00+05:00', ph: 7.31, paco2_mmhg: 48 }];

test('явно артериальные формы КОС извлекаются', () => {
  for (const v of ['КОС (артериальная): pH 7,31, PaCO2 48 мм рт. ст.', 'КОС (артериальная кровь): pH 7,31, PaCO2 48 мм рт. ст.',
    'КОС артериальная: pH 7,31, PaCO2 48 мм рт. ст.', 'Газы артериальной крови: pH 7,31, PaCO2 48 мм рт. ст.',
    'pH 7,31; PaCO2 48 мм рт. ст.', 'pH=7,31, PaCO2=48 мм рт. ст.', 'pH 7,31, pCO2 48 мм рт. ст. (артериальная кровь)']) assert.deepEqual(gas(v), [G], v);
});
test('нераспознанные газы — предупреждение, без значения', () => {
  for (const v of ['pH 7,31, PaCO2 48 mmHg', 'pH 7,31, PaCO2 6,4 кПа', 'PaCO2 48 мм рт. ст., pH 7,31']) {
    const r = run(v);
    assert.equal(r.candidates.filter(c => c.field === 'blood_gases').length, 0, v);
    assert.ok(r.warnings.some(w => /газы крови .* не распознаны/.test(w)), v);
    assert.ok(!(r.time_warnings || []).some(w => /газы крови/.test(w)), 'не смешивается с предупреждениями о времени');
  }
});
test('неартериальные пробы: ни значения, ни предупреждения; pCO2 без артериальной крови — не PaCO2', () => {
  for (const v of ['КОС капиллярной крови: pH 7,31, pCO2 48 мм рт. ст.', 'КОС венозной крови: pH 7,31, PaCO2 48 мм рт. ст.']) {
    const r = run(v);
    assert.equal(r.candidates.filter(c => c.field === 'blood_gases').length, 0, v);
    assert.ok(!r.warnings.some(w => /газы крови/.test(w)), v);
  }
  assert.deepEqual(gas('pH 7,31, pCO2 48 мм рт. ст.'), []);
});
test('ИВЛ: средний род глагола извлекается, прочие формы — предупреждение', () => {
  assert.deepEqual(vent('PIP снижено с 22 до 20.'), [[{ at: '2026-03-02T08:00+05:00', parameter: 'PIP', from: 22, to: 20 }]]);
  for (const v of ['FiO2 увеличена с 40% до 50%.', 'PIP: 22 → 20 см H2O.', 'Снижен PIP с 22 до 20.', 'PIP снижен до 20 см H2O.', 'MAP снижено с 12 до 10.']) {
    const r = run(v);
    assert.equal(r.candidates.filter(c => c.field === 'vent_changes').length, 0, v);
    assert.ok(r.warnings.some(w => /параметров ИВЛ .* не распознано/.test(w)), v);
  }
  for (const v of ['SpO2 снизилась до 85%.', 'ЧД снизилась до 50 в мин.', 'PIP 20 см H2O, PEEP 5 см H2O.']) assert.ok(!run(v).warnings.some(w => /ИВЛ/.test(w)), v);
});
