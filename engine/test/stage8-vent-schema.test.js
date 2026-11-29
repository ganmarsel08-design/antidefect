// ЧЕРНОВИК предложения схемы stage8-vent-observation-0.1 — синтетические проверки. Движок и словарь не затрагиваются.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('./tools/vent-schema.js');
const TEXT = '02.03.2026 08:00 — ИВЛ SIMV, FiO2 0,4, PIP 18, PEEP 5, ЧД 40. 02.03.2026 14:00 — FiO2 30%.';
const ok = () => ({ kind: 'observation', observed_at: '2026-03-02T08:00+05:00', time_basis: 'event_time', mode: 'SIMV', fio2_fraction: 0.4, pip_cmh2o: 18, peep_cmh2o: 5, rate_per_min: 40, source: { kind: 'text', fragment: 'FiO2 0,4, PIP 18, PEEP 5' } });

test('допустимое наблюдение принимается; только FiO2 или только режим — тоже', () => {
  assert.deepEqual(V.validate(ok(), TEXT), []);
  assert.deepEqual(V.validate({ kind: 'observation', observed_at: '2026-03-02T14:00+05:00', time_basis: 'record_time', fio2_fraction: 0.3, source: { kind: 'table', fragment: 'FiO2 30%' } }, TEXT), []);
  assert.deepEqual(V.validate({ kind: 'observation', observed_at: '2026-03-02T08:00+05:00', time_basis: 'unknown', mode: 'CPAP', source: { kind: 'text', fragment: 'ИВЛ SIMV' } }, TEXT), []);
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
  bad({ source: { kind: 'text', fragment: 'FiO2 0,9 выдумано' } }, /цитаты нет в тексте/);
  assert.match(V.validate({ kind: 'observation', observed_at: '2026-03-02T08:00+05:00', time_basis: 'event_time', source: { kind: 'text', fragment: 'FiO2 0,4' } }, TEXT).join(), /нет ни одного параметра/);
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
  assert.deepEqual(V.parseFio2('21%'), { fraction: 0.21 });
  assert.deepEqual(V.parseFio2('100%'), { fraction: 1 });
  const a = ok(), b = Object.assign(ok(), { observed_at: '2026-03-02T14:00+05:00', fio2_fraction: 0.3, source: { kind: 'text', fragment: 'FiO2 30%' } });
  assert.deepEqual(V.validate(b, TEXT), [], 'второе наблюдение допустимо само по себе');
  assert.equal(V.validate(Object.assign({}, b, { source: { kind: 'text', fragment: 'FiO2 30% снижено врачом' } }), TEXT).length, 1, 'выдуманная цитата — ошибка');
  assert.ok(!('vent_changes' in a) && !('changed_by' in a) && a.kind === 'observation');
});
test('схема не подключена к движку и словарю: файлы движка не ссылаются на неё', () => {
  const fs = require('fs'), path = require('path');
  for (const f of ['../case-builder.js', '../derive.js', '../rules-engine.js', '../extract/extract.js', '../../rules/pilot-rules.json']) assert.ok(!/vent-schema|vent-observation|respiratory_observations/.test(fs.readFileSync(path.join(__dirname, f), 'utf8')), f);
});
