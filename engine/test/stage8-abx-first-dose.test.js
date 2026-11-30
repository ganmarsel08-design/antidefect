// Этап 8: «первая доза» — только антибактериальный препарат; статусы препаратов в косвенных падежах. Только синтетические данные.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const ex = t => X.extract(t, { tz: '+05:00' });
const fields = t => Object.fromEntries(ex(t).candidates.map(c => [c.field, c.value]));
const meds = t => ex(t).medication_events.map(e => [e.drug, e.status]);

test('исправлено: «Первая доза кофеина/сурфактанта/парацетамола введена …» — не время первой дозы антибиотика', () => {
  for (const d of ['кофеина', 'сурфактанта', 'парацетамола', 'фуросемида']) {
    const f = fields(`Первая доза ${d} введена 18.03.2026 14:30.`);
    assert.equal(f.first_abx_dose_administered_at, undefined, d);
    assert.equal(f.antibiotics_started, undefined, d);
  }
  const f = fields('18.03.2026 14:30 — введена первая доза кофеина.');
  assert.equal(f.first_abx_dose_administered_at, undefined);
});

test('прежнее поведение сохранено: «Первая доза ампициллина введена ДД.ММ.ГГГГ ЧЧ:ММ» — время первой дозы', () => {
  assert.equal(fields('Первая доза ампициллина введена 18.03.2026 14:30.').first_abx_dose_administered_at, '2026-03-18T14:30+05:00');
  assert.equal(fields('Первая доза гентамицина введена 18.03.2026 15:00.').first_abx_dose_administered_at, '2026-03-18T15:00+05:00');
});

test('«ДД.ММ.ГГГГ ЧЧ:ММ — введена первая доза ампициллина» — как «…первая доза антибиотика»; время записи не становится временем события', () => {
  const r = ex('18.03.2026 14:30 — введена первая доза ампициллина.');
  const c = r.candidates.find(x => x.field === 'first_abx_dose_administered_at');
  assert.equal(c.value, '2026-03-18T14:30+05:00');
  assert.notEqual(c.time_basis, 'event_time');
  assert.equal(r.candidates.find(x => x.field === 'antibiotics_started').value, true);
});

test('негатив: план, отказ и «не введена» — не введение', () => {
  assert.equal(fields('18.03.2026 14:30 — планируется первая доза ампициллина.').first_abx_dose_administered_at, undefined);
  assert.equal(fields('18.03.2026 14:30 — первая доза ампициллина не введена.').first_abx_dose_administered_at, undefined);
});

test('статусы препаратов: косвенные падежи АБ распознаются и нормализуются к названию', () => {
  assert.deepEqual(meds('18.03.2026 14:30 — введена первая доза ампициллина.'), [['ампициллин', 'administered']]);
  assert.deepEqual(meds('19.03.2026 10:00 — лечение гентамицином отменено.'), [['гентамицин', 'cancelled']]);
  assert.deepEqual(meds('19.03.2026 10:00 — планируется начать гентамицин.'), [['гентамицин', 'planned']]);
  assert.deepEqual(meds('19.03.2026 10:00 — назначено: ампициллин 150 мг в/в.'), [['ампициллин', 'prescribed']]);
});

test('негатив: слова, начинающиеся как АБ, но длиннее допустимого окончания, не считаются препаратом', () => {
  assert.deepEqual(meds('19.03.2026 10:00 — ампициллиновый ряд обсуждён.'), []);
});
