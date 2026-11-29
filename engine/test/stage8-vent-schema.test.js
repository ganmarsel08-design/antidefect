// ЧЕРНОВИК предложения схемы stage8-vent-observation-0.1 — синтетические проверки. Движок и словарь не затрагиваются.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('./tools/vent-schema.js');
const TEXT = '02.03.2026 08:00 — ИВЛ SIMV, FiO2 0,4, PIP 18, PEEP 5, ЧД 40. 02.03.2026 14:00 — FiO2 30%.';
const at = f => ({ fragment: f, start: TEXT.indexOf(f) });
const src = (f, kind = 'text') => Object.assign({ kind }, at(f));
const ok = () => ({ kind: 'observation', observed_at: '2026-03-02T08:00+05:00', time_basis: 'event_time', time_confirmation: Object.assign({ basis: 'в записи указано время 08:00 напротив параметров' }, at('02.03.2026 08:00')), mode: 'SIMV', fio2_fraction: 0.4, pip_cmh2o: 18, peep_cmh2o: 5, rate_per_min: 40, source: src('FiO2 0,4, PIP 18, PEEP 5') });

test('допустимое наблюдение принимается; только FiO2 или только режим — тоже', () => {
  assert.deepEqual(V.validate(ok(), TEXT), []);
  assert.deepEqual(V.validate({ kind: 'observation', observed_at: '2026-03-02T14:00+05:00', time_basis: 'record_time', fio2_fraction: 0.3, source: src('FiO2 30%', 'table') }, TEXT), []);
  assert.deepEqual(V.validate({ kind: 'observation', observed_at: '2026-03-02T08:00+05:00', time_basis: 'unknown', mode: 'CPAP', source: src('ИВЛ SIMV') }, TEXT), []);
});
const bad = (patch, re) => { const o = Object.assign(ok(), patch); for (const k of Object.keys(patch)) if (patch[k] === undefined) delete o[k]; assert.match(V.validate(o, TEXT).join(' | '), re); };
test('недопустимые элементы отклоняются своими сообщениями', () => {
  bad({ kind: 'action' }, /kind/);
  bad({ observed_at: '2026-03-02 08:00' }, /observed_at/);
  bad({ observed_at: undefined }, /observed_at/);
  bad({ time_basis: 'maybe' }, /time_basis/);
  bad({ time_basis: undefined }, /time_basis/);
  bad({ mode: 'BIPAP' }, /mode/);
  bad({ fio2_fraction: 40 }, /fio2_fraction: доля/);
  bad({ fio2_fraction: 0.1 }, /fio2_fraction: доля/);
  bad({ fio2_fraction: '0,4' }, /fio2_fraction: не число/);
  bad({ pip_cmh2o: -1 }, /pip_cmh2o: отрицательное/);
  bad({ source: undefined }, /source/);
  bad({ source: { kind: 'text', fragment: 'FiO2 0,9 выдумано', start: 0 } }, /цитаты нет в тексте/);
  assert.match(V.validate({ kind: 'observation', observed_at: '2026-03-02T08:00+05:00', time_basis: 'event_time', source: src('FiO2 0,4') }, TEXT).join(), /нет ни одного параметра/);
});
test('единица FiO2: процент и доля приводятся, голое число без единицы — предупреждение, не значение', () => {
  assert.deepEqual(V.parseFio2('30%'), { fraction: 0.3 });
  assert.deepEqual(V.parseFio2('FiO2 0,4'), { fraction: 0.4 });
  assert.deepEqual(V.parseFio2('0,35 доля'), { fraction: 0.35 });
  assert.ok(V.parseFio2('40').warning, 'голое 40 — неоднозначно');
  assert.ok(V.parseFio2('0,4').warning, 'голое 0,4 без FiO2/доля — неоднозначно');
  assert.ok(V.parseFio2('140%').warning);
  assert.ok(V.parseFio2('10%').warning);
  assert.ok(V.parseFio2('много кислорода').warning);
});
test('границы: FiO2 21 % и 100 % допустимы; изменение между наблюдениями не создаёт действие врача', () => {
  assert.deepEqual(V.parseFio2('30.5%'), { fraction: 0.305 });
  assert.deepEqual(V.parseFio2('30,5 %'), { fraction: 0.305 });
  assert.deepEqual(V.parseFio2('21%'), { fraction: 0.21 });
  assert.deepEqual(V.parseFio2('100%'), { fraction: 1 });
  const a = ok(), b = Object.assign(ok(), { observed_at: '2026-03-02T14:00+05:00', fio2_fraction: 0.3, source: src('FiO2 30%') });
  assert.deepEqual(V.validate(b, TEXT), [], 'второе наблюдение допустимо само по себе');
  assert.equal(V.validate(Object.assign({}, b, { source: { kind: 'text', fragment: 'FiO2 30% снижено врачом', start: TEXT.indexOf('FiO2 30%') } }), TEXT).length, 1, 'выдуманная цитата — ошибка');
  assert.ok(!('vent_changes' in a) && !('changed_by' in a) && a.kind === 'observation');
});
test('календарная валидация времени: невозможные даты и смещения отклоняются, 29.02 только в високосный год', () => {
  for (const d of ['2026-99-99T99:99+99:99', '2026-02-29T08:00+05:00', '2026-04-31T08:00+05:00', '2026-13-01T08:00+05:00', '2026-03-02T24:00+05:00', '2026-03-02T08:60+05:00', '2026-03-02T08:00:60+05:00', '2026-03-02T08:00+15:00', '2026-03-02T08:00+05:60', '2026-00-10T08:00+05:00']) bad({ observed_at: d, time_confirmation: ok().time_confirmation }, /observed_at/);
  for (const d of ['2028-02-29T08:00+05:00', '2026-03-02T23:59:59-03:30', '2026-12-31T00:00Z'.replace('Z', '+00:00')]) assert.deepEqual(V.validate(Object.assign(ok(), { observed_at: d }), TEXT), [], d);
});
test('привязка цитаты: start обязателен и целый, текст обязателен, фрагмент должен лежать ровно по смещению (не в другой строке)', () => {
  bad({ source: { kind: 'text', fragment: 'FiO2 0,4, PIP 18, PEEP 5' } }, /source: start/);
  bad({ source: { kind: 'text', fragment: 'FiO2 0,4, PIP 18, PEEP 5', start: 1.5 } }, /source: start/);
  bad({ source: { kind: 'text', fragment: 'FiO2 0,4, PIP 18, PEEP 5', start: -1 } }, /source: start/);
  bad({ source: { kind: 'text', fragment: 'FiO2 0,4, PIP 18, PEEP 5', start: TEXT.indexOf('FiO2 30%') } }, /по смещению/);
  bad({ source: { kind: 'text', fragment: 'FiO2 30%', start: TEXT.indexOf('FiO2 30%') + 1 } }, /по смещению/);
  assert.match(V.validate(ok()).join(), /не передан текст/, 'без текста цитату проверить нельзя — отказ');
  assert.match(V.validate(ok(), 5).join(), /не передан текст/);
});
test('время события только с подтверждением: цитата по смещению и основание; сырое наблюдение — record_time/unknown без подтверждения', () => {
  bad({ time_confirmation: undefined }, /time_confirmation: нужен fragment/);
  bad({ time_confirmation: { fragment: '02.03.2026 08:00', start: 0, basis: '' } }, /основание/);
  bad({ time_confirmation: { basis: 'x', fragment: '02.03.2026 08:00', start: 5 } }, /time_confirmation: цитаты нет/);
  bad({ time_confirmation: { basis: 'x', fragment: 'выдумано', start: 0 } }, /time_confirmation: цитаты нет/);
  bad({ time_basis: 'record_time' }, /time_confirmation допустимо только/);
  bad({ time_basis: 'unknown' }, /time_confirmation допустимо только/);
  assert.deepEqual(V.validate(Object.assign(ok(), { time_basis: 'record_time', time_confirmation: undefined }), TEXT), []);
});
test('неизвестный режим: mode=other + mode_raw (не угадывается); mode_raw без other или без текста отклоняется', () => {
  assert.deepEqual(V.validate(Object.assign(ok(), { mode: 'other', mode_raw: 'BiPAP-ST' }), TEXT), []);
  bad({ mode: 'other' }, /mode_raw: для mode=other/);
  bad({ mode: 'other', mode_raw: '  ' }, /mode_raw: для mode=other/);
  bad({ mode_raw: 'SIMV+PS' }, /mode_raw допустим только/);
  bad({ mode: 'BIPAP' }, /mode вне перечня/);
});
test('схема не подключена к движку и словарю: файлы движка не ссылаются на неё', () => {
  const fs = require('fs'), path = require('path');
  for (const f of ['../case-builder.js', '../derive.js', '../rules-engine.js', '../extract/extract.js', '../../rules/pilot-rules.json']) assert.ok(!/vent-schema|vent-observation|respiratory_observations/.test(fs.readFileSync(path.join(__dirname, f), 'utf8')), f);
});
