// Стресс отрицаний 01.12: правила этапа 7 («ДД.ММ.ГГГГ ЧЧ:ММ — событие») выдавали время события, отмеченного
// в той же записи как невыполненное («— не …», «— не выполнено») или как ошибочная запись. Такие события не выдаются.
// План, сомнение («?») и другой человек («у матери:») по-прежнему остаются кандидатами со статусом «не подтверждено».
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const at = (t, f) => X.extract(t, { tz: '+05:00' }).candidates.filter(c => c.field === f);

const CASES = [
  ['04.03.2026 10:00', 'антибиотики отменены', 'antibiotics_stopped_at'],
  ['13.04.2026 10:30', 'кормление прекращено', 'enteral_feeding_stopped_at'],
  ['13.04.2026 10:40', 'установлен назогастральный зонд 6 Fr для декомпрессии', 'ng_tube_placed_at'],
  ['16.05.2026 12:30', 'установлен диагноз НЭК 2б', 'nec_diagnosed_at'],
  ['13.04.2026 15:00', 'очная консультация детского хирурга: оперативное лечение не показано', 'surgeon_consult_at'],
];

test('исходная запись даёт время события (контроль)', () => {
  for (const [dt, ph, f] of CASES) assert.equal(at(`${dt} — ${ph}.`, f).length, 1, ph);
});
test('«— не …», «— не выполнено», «(ошибочная запись)» → время события не выдаётся', () => {
  for (const [dt, ph, f] of CASES) {
    assert.deepEqual(at(`${dt} — не ${ph}.`, f), [], 'не: ' + ph);
    assert.deepEqual(at(`${dt} — ${ph} — не выполнено.`, f), [], 'не выполнено: ' + ph);
    assert.deepEqual(at(`${dt} — ${ph} (ошибочная запись).`, f), [], 'ошибочная запись: ' + ph);
  }
});
test('план, «?», другой человек — кандидат остаётся, но не подтверждён и не event_time', () => {
  for (const [dt, ph, f] of CASES) for (const t of [`${dt} — планируется: ${ph}.`, `${dt} — ${ph}?`, `${dt} — у матери: ${ph}.`]) {
    for (const c of at(t, f)) {
      assert.equal(c.status, 'не подтверждено', t);
      assert.notEqual(c.time_basis, 'event_time', t);
    }
  }
});
test('отрицание другой части записи не снимает событие', () => {
  assert.equal(at('10.06.2026 16:00 — кормление прекращено, зонд не установлен.', 'enteral_feeding_stopped_at').length, 1);
  assert.equal(at('13.04.2026 15:00 — очная консультация детского хирурга: оперативное лечение не показано.', 'surgeon_consult_at').length, 1);
});
