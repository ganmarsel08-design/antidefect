// Этап 8: своё время события у элементов списков (СРБ, КОС, изменения ИВЛ) против времени заголовка записи.
// Только синтетические данные. Время записи не выдаётся за время события; неоднозначное — не подставляется.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const ex = t => X.extract(t, { tz: '+05:00' });
const list = (r, f) => { const c = r.candidates.find(x => x.field === f); return c ? c.value : []; };
const amb = (r, f) => r.warnings.some(w => w.startsWith(f + ':') && /неоднозначно/.test(w));

test('СРБ «взят в 09:40» — один элемент 09:40 event_time (раньше два: 10:00 и 09:40)', () => {
  const r = ex('03.07.2026 10:00 — исходный СРБ взят в 09:40.');
  assert.deepEqual(list(r, 'crp_samples'), [{ drawn_at: '2026-07-03T09:40+05:00', purpose: 'baseline' }]);
  const c = r.candidates.find(x => x.field === 'crp_samples');
  assert.deepEqual(c.time_basis_items.map(i => i.time_basis), ['event_time']);
});

test('СРБ «взят вчера» — время записи не подставлено, предупреждение', () => {
  const r = ex('03.07.2026 10:00 — исходный СРБ взят вчера.');
  assert.deepEqual(list(r, 'crp_samples'), []);
  assert.ok(amb(r, 'crp_samples'));
});

test('время в скобках сразу после события («(забор в 09:30)») — не 10:00, предупреждение', () => {
  for (const [t, f] of [['03.07.2026 10:00 — исходный СРБ взят (забор в 09:30).', 'crp_samples'],
    ['03.07.2026 10:00 — кровь на посев взята (забор в 09:30).', 'blood_culture_drawn_at'],
    ['03.07.2026 10:00 — pH 7,45, PaCO2 28 мм рт. ст. (забор в 09:30).', 'blood_gases']]) {
    const r = ex(t);
    const c = r.candidates.find(x => x.field === f);
    assert.ok(!c || !JSON.stringify(c.value).includes('T10:00'), t);
    assert.ok(amb(r, f), t);
  }
});

test('КОС: «(венозная)» после «мм рт. ст.» — не артериальная, PaCO2 не записывается', () => {
  assert.deepEqual(list(ex('03.07.2026 10:00 — pH 7,45, PaCO2 28 мм рт. ст. (венозная).'), 'blood_gases'), []);
});

test('ИВЛ «PIP снижен … в 09:50» — время записи 10:00 не подставлено, предупреждение', () => {
  const r = ex('03.07.2026 10:00 — PIP снижен с 22 до 19 в 09:50.');
  assert.ok(!JSON.stringify(list(r, 'vent_changes')).includes('T10:00'));
  assert.ok(amb(r, 'vent_changes'));
});

test('прежнее сохранено: без своего времени — время записи, document_time; без предупреждения', () => {
  for (const [t, f] of [['03.07.2026 10:00 — исходный СРБ взят.', 'crp_samples'], ['03.07.2026 10:00 — PIP снижен с 22 до 19.', 'vent_changes'],
    ['03.07.2026 10:00 — pH 7,45, PaCO2 28 мм рт. ст.', 'blood_gases']]) {
    const r = ex(t);
    const v = list(r, f);
    assert.equal(v.length, 1, t);
    assert.ok(JSON.stringify(v[0]).includes('2026-07-03T10:00+05:00'), t);
    const c = r.candidates.find(x => x.field === f);
    assert.notEqual(c.time_basis_items[0].time_basis, 'event_time', t);
    assert.ok(!amb(r, f), t);
  }
});
