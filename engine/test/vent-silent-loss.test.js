// Продолжение issue #50: изменение параметров ИВЛ не должно теряться молча. Либо точное значение, либо явное предупреждение.
// Только синтетика; пороги и эталоны не меняются.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), X = require('../extract/extract.js');
const AT = '2026-03-02T08:00+05:00', run = v => X.extract('02.03.2026 08:00 — ' + v, { tz: '+05:00' });
const vent = r => r.candidates.filter(c => c.field === 'vent_changes').flatMap(c => c.value), warns = r => r.warnings.filter(w => /параметров ИВЛ/.test(w));

test('дробные значения: точка и запятая, исходное и конечное', () => {
  for (const [v, p, from, to] of [['PEEP снижено с 6 до 5.5 см H2O.', 'PEEP', 6, 5.5], ['PEEP снижено с 6 до 5,5 см H2O.', 'PEEP', 6, 5.5], ['PEEP повышено с 5.5 до 6.', 'PEEP', 5.5, 6], ['PEEP повышено с 5,5 до 6,5', 'PEEP', 5.5, 6.5], ['FiO2 снижено с 0,40 до 0,35', 'FiO2', 0.4, 0.35]]) {
    const r = run(v); assert.deepEqual(vent(r), [{ at: AT, parameter: p, from, to }], v); assert.deepEqual(warns(r), [], v);
  }
});
test('ПДКВ — то же, что PEEP; цитата сохраняет написание карты', () => {
  const t = '02.03.2026 08:00 — ПДКВ снижено с 6,0 до 5,5 см вод. ст.', r = X.extract(t, { tz: '+05:00' }); assert.deepEqual(vent(r), [{ at: AT, parameter: 'PEEP', from: 6, to: 5.5 }]);
  const c = r.candidates.find(x => x.field === 'vent_changes'), f = (c.fragments || [c])[0]; assert.match(t.slice(f.start, f.end), /ПДКВ снижено с 6,0 до 5,5$/);
});
test('два изменения в одной записи: непрочитанное названо в предупреждении', () => {
  for (const v of ['PIP снижено с 22 до 20,5, PEEP с 6 до 5,5', 'PIP снижено с 22 до 20, PEEP снижено с 6 до 5,5', 'FiO2 снижено с 0,40 до 0,35; ПДКВ с 6 до 5,5']) { const r = run(v); assert.equal(vent(r).length, 1, v); assert.equal(warns(r).length, 1, v); assert.match(warns(r)[0], /1 из 2/); }
});
test('иные формы записи дают предупреждение, а не тишину', () => { for (const v of ['ПДКВ 6 → 5,5', 'ПДКВ увеличено до 5,5', 'PEEP 6 -> 5,5', 'PEEP увеличено до 5.5']) { const r = run(v); assert.deepEqual(vent(r), [], v); assert.equal(warns(r).length, 1, v); } });
test('простая запись параметров без изменения предупреждения не даёт', () => { for (const v of ['ИВЛ: PIP 20, PEEP 5,5, FiO2 0,25', 'ПДКВ 5,5, состояние стабильное']) assert.deepEqual(warns(run(v)), [], v); });
