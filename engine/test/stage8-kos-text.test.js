// Этап 8: газы крови (КОС) и изменения ИВЛ в тексте записи — полнота и безопасность. Только синтетические данные.
// Пороги, правила и словарь не менялись. Источник «артериальный» — только явное обозначение PaCO2; единица мм рт. ст. обязательна.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const TZ = '+05:00';
const get = (t, f) => { const r = X.extract(t, { tz: TZ }); return r.candidates.find(c => c.field === f); };
const gases = t => { const c = get(t, 'blood_gases'); return c ? c.value : []; };

test('КОС: исходная форма этапа 7 извлекается как прежде', () => {
  assert.deepEqual(gases('02.03.2026 08:00 — pH 7,31, PaCO2 48 мм рт. ст.'), [{ drawn_at: '2026-03-02T08:00+05:00', ph: 7.31, paco2_mmhg: 48 }]);
});

test('КОС: префикс «КОС:» и «КОС артериальной крови:» не мешает извлечению', () => {
  assert.deepEqual(gases('02.03.2026 08:00 — КОС артериальной крови: pH 7,31, PaCO2 48 мм рт. ст.'), [{ drawn_at: '2026-03-02T08:00+05:00', ph: 7.31, paco2_mmhg: 48 }]);
  assert.deepEqual(gases('02.03.2026 09:00 — КОС: pH 7,35, PaCO2 44 мм рт. ст.'), [{ drawn_at: '2026-03-02T09:00+05:00', ph: 7.35, paco2_mmhg: 44 }]);
});

test('КОС: десятичная точка и дробный PaCO2 — как записано, без округления; «мм рт.ст.» слитно', () => {
  assert.deepEqual(gases('02.03.2026 18:00 — КОС: pH 7.52, PaCO2 25,5 мм рт.ст.'), [{ drawn_at: '2026-03-02T18:00+05:00', ph: 7.52, paco2_mmhg: 25.5 }]);
});

test('КОС: критические значения не отсекаются никаким «физиологическим диапазоном»', () => {
  assert.deepEqual(gases('02.03.2026 18:00 — pH 6,85, PaCO2 120 мм рт. ст.'), [{ drawn_at: '2026-03-02T18:00+05:00', ph: 6.85, paco2_mmhg: 120 }]);
  assert.deepEqual(gases('02.03.2026 19:00 — pH 7,70, PaCO2 14 мм рт. ст.'), [{ drawn_at: '2026-03-02T19:00+05:00', ph: 7.7, paco2_mmhg: 14 }]);
});

test('КОС негатив: в записи назван капиллярный/венозный/смешанный источник — противоречие, не извлекается (раньше извлекалось)', () => {
  assert.deepEqual(gases('02.03.2026 12:00 — pH 7,45, PaCO2 28 мм рт. ст., кровь капиллярная.'), []);
  assert.deepEqual(gases('02.03.2026 12:00 — pH 7,45, PaCO2 28 мм рт. ст. (венозная проба)'), []);
  assert.deepEqual(gases('02.03.2026 12:00 — pH 7,45, PaCO2 28 мм рт. ст., смешанная кровь'), []);
  assert.deepEqual(gases('02.03.2026 12:00 — КОС венозной крови: pH 7,30, PaCO2 50 мм рт. ст.'), []);
});

test('КОС (ревью к #33): «венозный доступ», «капиллярное наполнение», венозная кровь на другой анализ — не источник пробы, PaCO2 извлекается', () => {
  const g = [{ drawn_at: '2026-03-02T08:00+05:00', ph: 7.31, paco2_mmhg: 48 }];
  assert.deepEqual(gases('02.03.2026 08:00 — КОС артериальной крови: pH 7,31, PaCO2 48 мм рт. ст.; венозный доступ функционирует'), g);
  assert.deepEqual(gases('02.03.2026 08:00 — pH 7,31, PaCO2 48 мм рт. ст., капиллярное наполнение 2 с'), g);
  assert.deepEqual(gases('02.03.2026 08:00 — pH 7,31, PaCO2 48 мм рт. ст. Венозная кровь на биохимию взята.'), g);
  assert.deepEqual(gases('02.03.2026 08:00 — pH 7,31, PaCO2 48 мм рт. ст.; кровь из вены на посев'), g);
});

test('КОС негатив (ревью к #33): неартериальная характеристика самой пробы в той же части записи — не извлекается', () => {
  assert.deepEqual(gases('02.03.2026 12:00 — pH 7,45, PaCO2 28 мм рт. ст., проба из вены'), []);
  assert.deepEqual(gases('02.03.2026 12:00 — pH 7,45, PaCO2 28 мм рт. ст., капиллярная проба'), []);
  assert.deepEqual(gases('02.03.2026 12:00 — pH 7,45, PaCO2 28 мм рт. ст., образец венозный'), []);
  assert.deepEqual(gases('02.03.2026 12:00 — pH 7,45, PaCO2 28 мм рт. ст., капиллярная.'), []);
  assert.deepEqual(gases('02.03.2026 12:00 — pH 7,45, PaCO2 28 мм рт. ст. (венозная)'), []);
});

test('КОС негатив: pCO2 без «a», кПа, без единицы — не PaCO2 в мм рт. ст., не извлекается', () => {
  assert.deepEqual(gases('02.03.2026 18:00 — pH 7,40, pCO2 40 мм рт. ст.'), []);
  assert.deepEqual(gases('02.03.2026 18:00 — pH 7,40, PaCO2 5,3 кПа'), []);
  assert.deepEqual(gases('02.03.2026 18:00 — pH 7,40, PaCO2 40'), []);
});

test('КОС: время заголовка записи — не время забора; тип времени не event_time, нужно явное подтверждение (S8-4)', () => {
  const c = get('02.03.2026 08:00 — КОС артериальной крови: pH 7,31, PaCO2 48 мм рт. ст.', 'blood_gases');
  assert.equal(c.time_basis_items.length, 1);
  assert.ok(c.time_basis_items.every(b => b.time_basis !== 'event_time'), JSON.stringify(c.time_basis_items));
  assert.equal(c.status, 'не подтверждено');
});

test('КОС: динамика из нескольких записей — каждый элемент со своей цитатой и временем, порядок сохранён', () => {
  const t = '02.03.2026 08:00 — pH 7,31, PaCO2 48 мм рт. ст.\n02.03.2026 14:00 — КОС: pH 7,44, PaCO2 32 мм рт. ст.\n02.03.2026 15:00 — pH 7,46, PaCO2 30 мм рт. ст., капиллярная.';
  const c = get(t, 'blood_gases');
  assert.deepEqual(c.value.map(x => [x.drawn_at, x.paco2_mmhg]), [['2026-03-02T08:00+05:00', 48], ['2026-03-02T14:00+05:00', 32]]);
  assert.equal(c.time_basis_items.length, 2);
  for (const x of c.time_basis_items) assert.equal(t.slice(x.start, x.end), x.fragment);
  assert.ok(!c.fragments.some(f => /капилляр/.test(f.text)));
});

test('ИВЛ: «увеличен/уменьшен» равнозначны «повышен/снижен»; значение — как записано', () => {
  const v = t => (get(t, 'vent_changes') || { value: [] }).value;
  assert.deepEqual(v('02.03.2026 14:05 — PEEP увеличен с 5 до 6 см вод. ст.'), [{ at: '2026-03-02T14:05+05:00', parameter: 'PEEP', from: 5, to: 6 }]);
  assert.deepEqual(v('02.03.2026 14:05 — PIP уменьшен с 22 до 18 см вод. ст.'), [{ at: '2026-03-02T14:05+05:00', parameter: 'PIP', from: 22, to: 18 }]);
  assert.deepEqual(v('02.03.2026 14:05 — Частота увеличена с 40 до 50'), [{ at: '2026-03-02T14:05+05:00', parameter: 'Частота', from: 40, to: 50 }]);
});

test('ИВЛ негатив: план и обсуждение изменения — не изменение', () => {
  const v = t => (get(t, 'vent_changes') || { value: [] }).value;
  assert.deepEqual(v('02.03.2026 14:05 — планируется PIP снизить с 22 до 18'), []);
  assert.deepEqual(v('02.03.2026 14:05 — рекомендовано: PEEP увеличить с 5 до 6'), []);
});
