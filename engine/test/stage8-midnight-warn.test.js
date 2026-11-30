// Этап 8: записи «ЧЧ:ММ —» после перехода через полночь под заголовком раздела с одной датой.
// Только синтетические данные. Дата таких записей неизвестна: время не угадывается, но и не теряется молча.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const ex = t => X.extract(t, { tz: '+05:00' });
const midnight = r => r.warnings.filter(w => /переход через полночь/.test(w));

test('«23:40 …», затем «00:20 — Кормление прекращено» — время не подставлено, предупреждение врачу', () => {
  const r = ex('Дневник 03.07.2026\n23:40 — Осмотр.\n00:20 — Кормление прекращено.\n00:30 — Осмотр. В 00:35 введена первая доза антибиотиков.');
  assert.equal(r.candidates.find(c => c.field === 'enteral_feeding_stopped_at'), undefined);
  assert.equal(r.candidates.find(c => c.field === 'first_abx_dose_administered_at'), undefined);
  const w = midnight(r);
  assert.equal(w.length, 1, 'одно предупреждение на переход');
  assert.ok(w[0].includes('00:20') && w[0].includes('23:40') && w[0].includes('2026-07-03'));
});

test('без перехода через полночь — время из даты раздела, без предупреждения', () => {
  const r = ex('Дневник 03.07.2026\n08:40 — Осмотр.\n09:20 — Кормление прекращено.');
  const c = r.candidates.find(x => x.field === 'enteral_feeding_stopped_at');
  assert.equal(c.value, '2026-07-03T09:20+05:00');
  assert.deepEqual(midnight(r), []);
});

test('новый заголовок с датой после перехода восстанавливает дату; предупреждение — только о прежнем разделе', () => {
  const r = ex('Дневник 03.07.2026\n23:40 — Осмотр.\n00:20 — Осмотр.\nДневник 04.07.2026\n00:50 — Кормление прекращено.');
  assert.equal(r.candidates.find(c => c.field === 'enteral_feeding_stopped_at').value, '2026-07-04T00:50+05:00');
  assert.equal(midnight(r).length, 1);
});
