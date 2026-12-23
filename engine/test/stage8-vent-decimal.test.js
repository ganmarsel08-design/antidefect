// Issue #50: десятичная точка в значениях изменения ИВЛ («PEEP снижено с 6 до 5.5») молча отбрасывалась — извлекалось 5,
// фрагмент обрывался на «до 5», предупреждения не было. Ожидание: точное значение с полным фрагментом, либо отсутствие
// кандидата и явное предупреждение о неполном прочтении. Только синтетика; пороги и эталоны не меняются.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const AT = '2026-03-02T08:00+05:00';
const run = v => X.extract('02.03.2026 08:00 — ' + v, { tz: '+05:00' });
const ventC = r => r.candidates.filter(c => c.field === 'vent_changes');
const vent = v => ventC(run(v)).map(c => c.value);
const warned = r => r.warnings.some(w => /параметров ИВЛ .* не распознано/.test(w));

test('#50: десятичная точка в конечном значении извлекается точно, фрагмент полный', () => {
  const cases = [
    ['PEEP снижено с 6 до 5.5 см H2O.', 'PEEP', 6, 5.5, 'до 5.5'],
    ['PIP снижено с 22 до 20.5 см H2O.', 'PIP', 22, 20.5, 'до 20.5'],
    ['PEEP повышено с 5 до 5.5.', 'PEEP', 5, 5.5, 'до 5.5'],
  ];
  for (const [v, p, from, to, tail] of cases) {
    const r = run(v);
    assert.deepEqual(ventC(r).map(c => c.value), [[{ at: AT, parameter: p, from, to }]], v);
    const c = ventC(r)[0];
    const text = '02.03.2026 08:00 — ' + v;
    const f = (c.fragments || [c])[0];
    if (typeof f.start === 'number' && typeof f.end === 'number') assert.ok(text.slice(f.start, f.end).endsWith(tail), v + ' фрагмент: ' + text.slice(f.start, f.end));
    assert.ok(!warned(r), v);
  }
});

test('#50: десятичная точка в исходном значении и в обоих значениях', () => {
  assert.deepEqual(vent('PEEP снижено с 6.5 до 5 см H2O.'), [[{ at: AT, parameter: 'PEEP', from: 6.5, to: 5 }]]);
  assert.deepEqual(vent('PEEP снижено с 6.5 до 5.5 см H2O.'), [[{ at: AT, parameter: 'PEEP', from: 6.5, to: 5.5 }]]);
  assert.deepEqual(vent('FiO2 снижено с 0.45 до 0.35.'), [[{ at: AT, parameter: 'FiO2', from: 0.45, to: 0.35 }]]);
});

test('#50: запятая и целые числа — как раньше', () => {
  assert.deepEqual(vent('PEEP снижено с 6 до 5,5 см H2O.'), [[{ at: AT, parameter: 'PEEP', from: 6, to: 5.5 }]]);
  assert.deepEqual(vent('PEEP снижено с 6,5 до 5,5 см H2O.'), [[{ at: AT, parameter: 'PEEP', from: 6.5, to: 5.5 }]]);
  assert.deepEqual(vent('PIP снижено с 22 до 20.'), [[{ at: AT, parameter: 'PIP', from: 22, to: 20 }]]);
  assert.deepEqual(vent('PIP снижено с 22 до 20, PEEP без изменений.'), [[{ at: AT, parameter: 'PIP', from: 22, to: 20 }]]);
});

test('#50: частичное совпадение и неподдерживаемая запись — нет значения, есть предупреждение', () => {
  for (const v of ['PEEP снижено с 6 до 5.5.5 см H2O.', 'PEEP снижено с 6 до 5,5,5 см H2O.', 'FiO2 увеличено с 40 до 50%.',
    'FiO2 увеличено с 40 до 50 %.', 'PEEP снижено с 6. до 5 см H2O.']) {
    const r = run(v);
    assert.equal(ventC(r).length, 0, v + ' → ' + JSON.stringify(ventC(r).map(c => c.value)));
    assert.ok(warned(r), v);
  }
});
