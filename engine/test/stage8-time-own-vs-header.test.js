// Этап 8: своё время события в записи против времени заголовка записи (правила этапа 7 «ДАТА ВРЕМЯ — событие»).
// Только синтетические данные. Время записи не выдаётся за время события; неоднозначное — не подставляется.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const ex = t => X.extract(t, { tz: '+05:00' });
const at = (r, f) => { const c = r.candidates.find(x => x.field === f); return c ? [c.value, c.time_basis] : null; };

test('исправлено: «10:00 — кровь на посев взята в 08:25» — время забора 08:25 (раньше подставлялось 10:00)', () => {
  const r = ex('03.07.2026 10:00 — кровь на посев взята в 08:25.');
  assert.deepEqual(at(r, 'blood_culture_drawn_at'), ['2026-07-03T08:25+05:00', 'event_time']);
  const c = r.candidates.find(x => x.field === 'blood_culture_drawn_at');
  assert.ok(c.fragments.some(f => f.text.includes('08:25')));
});

test('исправлено: «вчера/накануне» — время записи не подставляется, предупреждение для врача', () => {
  for (const t of ['03.07.2026 10:00 — кровь на посев взята вчера в 23:40.', '03.07.2026 10:00 — кровь на посев взята накануне.', '03.07.2026 10:00 — первая доза антибиотика введена вчера в 23:40.']) {
    const r = ex(t);
    assert.equal(at(r, 'blood_culture_drawn_at'), null, t);
    assert.equal(at(r, 'first_abx_dose_administered_at'), null, t);
    assert.equal(at(r, 'abx_course_started_at'), null, t);
    assert.ok(r.warnings.some(w => /неоднозначно/.test(w)), t);
  }
});

test('прежнее сохранено: без своего времени — время записи, тип не event_time (S8-4)', () => {
  const r = ex('03.07.2026 10:00 — кровь на посев взята.');
  const v = at(r, 'blood_culture_drawn_at');
  assert.equal(v[0], '2026-07-03T10:00+05:00');
  assert.notEqual(v[1], 'event_time');
});

test('своё время равно времени записи — тип не повышается до event_time без подтверждения', () => {
  const r = ex('03.07.2026 10:00 — кровь на посев взята в 10:00.');
  const v = at(r, 'blood_culture_drawn_at');
  assert.equal(v[0], '2026-07-03T10:00+05:00');
  assert.notEqual(v[1], 'event_time');
});

test('явная полная дата и время события — как прежде, event_time', () => {
  assert.deepEqual(at(ex('03.07.2026 10:00 — кровь на посев взята 03.07.2026 08:25.'), 'blood_culture_drawn_at'), ['2026-07-03T08:25+05:00', 'event_time']);
});
