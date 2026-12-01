// Этап 8: записи «ЧЧ:ММ — …» под заголовком раздела с одной датой — правила этапа 7 («ДАТА ВРЕМЯ — событие»)
// теперь срабатывают и здесь (раньше рентгенограммы, изменения ИВЛ и начало курса АБ молча терялись).
// Только синтетические данные.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const ex = t => X.extract(t, { tz: '+05:00' });
const T = 'Дневник 13.04.2026\n13:30 — рентгенография в горизонтальном положении: пневматоз кишечника.\n14:20 — PIP снижен с 18 до 16 см H2O.\n15:00 — первая доза антибиотиков: ампициллин, гентамицин.';

test('рентгенограмма, ИВЛ, начало курса — найдены, дата из заголовка раздела, время — не event_time', () => {
  const r = ex(T);
  const g = f => r.candidates.find(c => c.field === f);
  assert.equal(g('xrays').value[0].at, '2026-04-13T13:30+05:00');
  assert.deepEqual(g('vent_changes').value, [{ at: '2026-04-13T14:20+05:00', parameter: 'PIP', from: 18, to: 16 }]);
  assert.equal(g('abx_course_started_at').value, '2026-04-13T15:00+05:00');
  for (const f of ['xrays', 'vent_changes']) for (const i of g(f).time_basis_items) { assert.notEqual(i.time_basis, 'event_time'); assert.match(i.time_source, /заголовка раздела/); }
  assert.notEqual(g('abx_course_started_at').time_basis, 'event_time');
});

test('цитаты — только реальный текст записи (без подставленной даты)', () => {
  const r = ex(T);
  for (const c of r.candidates) for (const f of c.fragments || [c]) assert.equal(T.slice(f.start, f.end), f.text, c.field);
  assert.ok(!r.candidates.some(c => (c.fragments || [c]).some(f => /13\.04\.2026 1[345]/.test(f.text))));
});

test('после перехода через полночь дата раздела не подставляется (предупреждение, как и раньше)', () => {
  const r = ex('Дневник 13.04.2026\n23:30 — Осмотр.\n00:30 — рентгенография в горизонтальном положении: пневматоз кишечника.');
  assert.equal(r.candidates.find(c => c.field === 'xrays'), undefined);
  assert.ok(r.warnings.some(w => /переход через полночь/.test(w)));
});

test('своё время в записи раздела — не время записи: либо своё, либо предупреждение', () => {
  const r = ex('Дневник 13.04.2026\n14:20 — PIP снижен с 18 до 16 см H2O в 13:20.');
  const c = r.candidates.find(x => x.field === 'vent_changes');
  assert.ok(!c || !JSON.stringify(c.value).includes('T14:20'));
  assert.ok(c || r.warnings.some(w => /неоднозначн/.test(w)));
});

test('запись с полной датой не обрабатывается дважды', () => {
  const r = ex('Дневник 13.04.2026\n13.04.2026 13:30 — рентгенография в горизонтальном положении: пневматоз кишечника.');
  assert.equal(r.candidates.find(c => c.field === 'xrays').value.length, 1);
});

// ревью к #40 (f564249): признак «дата из заголовка раздела» не зависит от смещения P (при 11 пробелах P=0)
test('отступ 0/10/11/12 пробелов: дата из заголовка раздела в источнике, цитаты точные, отказ с предупреждением', () => {
  for (const n of [0, 10, 11, 12]) {
    const pad = ' '.repeat(n);
    const t = `Дневник 13.04.2026\n${pad}13:30 — рентгенография в горизонтальном положении: пневматоз кишечника.`;
    const r = ex(t), c = r.candidates.find(x => x.field === 'xrays');
    assert.ok(c, 'отступ ' + n);
    assert.equal(c.value[0].at, '2026-04-13T13:30+05:00', 'отступ ' + n);
    assert.match(c.time_basis_items[0].time_source, /заголовка раздела/, 'отступ ' + n);
    for (const x of r.candidates) for (const f of x.fragments || [x]) assert.equal(t.slice(f.start, f.end), f.text, `отступ ${n}: ${x.field}`);
    const t2 = `Дневник 13.04.2026\n${pad}13:30 — рентгенография в горизонтальном положении: пневматоз кишечника вчера.`;
    const r2 = ex(t2);
    assert.ok(!JSON.stringify((r2.candidates.find(x => x.field === 'xrays') || {}).value || []).includes('T13:30'), 'отступ ' + n);
    assert.ok(r2.warnings.some(w => /неоднозначн/.test(w)), 'отступ ' + n);
  }
});
