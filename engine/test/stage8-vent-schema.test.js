// ЧЕРНОВИК предложения схемы stage8-vent-observation-0.1 — синтетические проверки (ответ на независимое ревью dd8c473). Движок и словарь не затрагиваются.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('./tools/vent-schema.js');
const TEXT = '02.03.2026 08:00 — ИВЛ SIMV, FiO2 0,4, PIP 18, PEEP 5, ЧД 40.\n02.03.2026 14:00 — FiO2 30%.\nПозже FiO2 0,4, PIP 18, PEEP 5 повторно.';
const at = f => TEXT.indexOf(f);
const src = (f, kind) => ({ kind: kind || 'text', fragment: f, start: at(f) });
const raw = () => ({ kind: 'observation', observed_at: '2026-03-02T08:00+05:00', time_basis: 'event_time', mode: 'SIMV', fio2_fraction: 0.4, pip_cmh2o: 18, peep_cmh2o: 5, rate_per_min: 40, source: src('FiO2 0,4, PIP 18, PEEP 5') });
const conf = () => Object.assign(raw(), { time_confirmation: { time_is_event: true, event_quote: '02.03.2026 08:00 — ИВЛ SIMV', basis_reason: 'время в начале строки — время самой записи настроек; другого времени нет' } });
const bad = (fn, patch, re) => { const o = fn(); for (const k of Object.keys(patch)) { if (patch[k] === undefined) delete o[k]; else o[k] = patch[k]; } assert.match(V.validateRaw(o, TEXT).join(' | '), re); };

test('сырое наблюдение: допустимые принимаются; подтверждение времени в сыром слое запрещено', () => {
  assert.deepEqual(V.validateRaw(raw(), TEXT), []);
  assert.deepEqual(V.validateRaw({ kind: 'observation', observed_at: '2026-03-02T14:00+05:00', time_basis: 'record_time', fio2_fraction: 0.3, source: src('FiO2 30%', 'table') }, TEXT), []);
  assert.deepEqual(V.validateRaw({ kind: 'observation', observed_at: '2026-03-02T08:00+05:00', time_basis: 'unknown', mode: 'CPAP', source: src('ИВЛ SIMV') }, TEXT), []);
  assert.match(V.validateRaw(conf(), TEXT).join(), /нет time_confirmation/);
});
test('сырое наблюдение: недопустимые элементы отклоняются своими сообщениями', () => {
  bad(raw, { kind: 'action' }, /kind/);
  bad(raw, { observed_at: '2026-03-02 08:00' }, /observed_at/);
  bad(raw, { observed_at: undefined }, /observed_at/);
  bad(raw, { time_basis: 'maybe' }, /time_basis/);
  bad(raw, { mode: 'BIPAP' }, /mode вне перечня/);
  bad(raw, { fio2_fraction: 40 }, /fio2_fraction: доля/);
  bad(raw, { fio2_fraction: 0.1 }, /fio2_fraction: доля/);
  bad(raw, { fio2_fraction: '0,4' }, /fio2_fraction: не число/);
  bad(raw, { pip_cmh2o: -1 }, /pip_cmh2o: отрицательное/);
  bad(raw, { source: undefined }, /source/);
  assert.match(V.validateRaw({ kind: 'observation', observed_at: '2026-03-02T08:00+05:00', time_basis: 'event_time', source: src('FiO2 0,4') }, TEXT).join(), /нет ни одного параметра/);
});
test('календарная валидация времени: невозможные даты, часы, секунды, смещения отклоняются', () => {
  for (const s of ['2026-99-99T99:99+99:99', '2026-02-30T08:00+05:00', '2026-13-01T08:00+05:00', '2026-04-31T08:00+05:00', '2026-03-02T24:00+05:00', '2026-03-02T08:60+05:00', '2026-03-02T08:00:60+05:00', '2026-03-02T08:00+15:00', '2026-03-02T08:00+05:60', '2026-03-02T08:00+14:30', '2025-02-29T08:00+05:00', '2026-00-10T08:00+05:00', '2026-03-00T08:00+05:00', '2026-03-02T08:00', '2026-03-02T08:00Z'])
    assert.equal(V.validIso(s), false, s);
  for (const s of ['2026-03-02T08:00+05:00', '2024-02-29T23:59:59-03:30', '2000-02-29T00:00+14:00', '2026-12-31T23:59:59+00:00'])
    assert.equal(V.validIso(s), true, s);
  bad(raw, { observed_at: '2026-99-99T99:99+99:99' }, /observed_at/);
});
test('источник: текст обязателен; offset целый и указывает ровно на фрагмент; фрагмент другой строки и дубль в другом месте отклоняются', () => {
  assert.match(V.validateRaw(raw()).join(), /text: нужен полный текст/);
  assert.match(V.validateRaw(raw(), '').join(), /text: нужен полный текст/);
  bad(raw, { source: { kind: 'text', fragment: 'FiO2 0,4, PIP 18, PEEP 5' } }, /source.start/);
  bad(raw, { source: Object.assign(src('FiO2 0,4, PIP 18, PEEP 5'), { start: 1.5 }) }, /source.start/);
  bad(raw, { source: Object.assign(src('FiO2 0,4, PIP 18, PEEP 5'), { start: -1 }) }, /source.start/);
  bad(raw, { source: Object.assign(src('FiO2 0,4, PIP 18, PEEP 5'), { start: 3 }) }, /другой фрагмент/);
  bad(raw, { source: src('FiO2 0,9 выдумано') }, /другой фрагмент|source/);
  const second = TEXT.lastIndexOf('FiO2 0,4, PIP 18, PEEP 5');
  assert.ok(second > at('FiO2 0,4, PIP 18, PEEP 5'));
  const o = raw(); o.source.start = second;
  assert.deepEqual(V.validateRaw(o, TEXT), [], 'тот же фрагмент по другому offset допустим, если offset точный (дубль различим по позиции)');
  bad(raw, { source: { kind: 'text', fragment: '02.03.2026 14:00 — FiO2 30%', start: at('FiO2 0,4') } }, /другой фрагмент/);
});
test('подтверждённый слой: event_time без поэлементного подтверждения не принимается; с цитатой события и основанием — принимается', () => {
  assert.deepEqual(V.validateConfirmed(conf(), TEXT), []);
  const miss = conf(); delete miss.time_confirmation;
  assert.match(V.validateConfirmed(miss, TEXT).join(), /не подтверждено поэлементно/);
  const mut = (p) => { const o = conf(); Object.assign(o.time_confirmation, p); return V.validateConfirmed(o, TEXT).join(' | '); };
  assert.match(mut({ time_is_event: false }), /time_is_event/);
  assert.match(mut({ time_is_event: 'да' }), /time_is_event/);
  assert.match(mut({ event_quote: '' }), /нужна цитата события/);
  assert.match(mut({ event_quote: 'выдуманная цитата' }), /цитаты нет в тексте/);
  assert.match(mut({ event_quote: '02.03.2026 14:00 — FiO2 30%' }), /не относится к строке фрагмента источника/);
  assert.match(mut({ basis_reason: '   ' }), /нужно основание/);
  assert.match(V.validateConfirmed(conf()).join(), /text: нужен полный текст/);
  const badRaw = conf(); badRaw.observed_at = '2026-02-30T08:00+05:00';
  assert.match(V.validateConfirmed(badRaw, TEXT).join(), /observed_at/);
});
test('единица FiO2: процент и доля приводятся без округления, голое число без единицы — предупреждение, не значение', () => {
  assert.deepEqual(V.parseFio2('30%'), { fraction: 0.3 });
  assert.deepEqual(V.parseFio2('30.5%'), { fraction: 0.305 });
  assert.deepEqual(V.parseFio2('30,5 %'), { fraction: 0.305 });
  assert.deepEqual(V.parseFio2('21,5%'), { fraction: 0.215 });
  assert.deepEqual(V.parseFio2('99.9%'), { fraction: 0.999 });
  assert.deepEqual(V.parseFio2('FiO2 0,4'), { fraction: 0.4 });
  assert.deepEqual(V.parseFio2('0,35 доля'), { fraction: 0.35 });
  assert.ok(V.parseFio2('40').warning, 'голое 40 — неоднозначно');
  assert.ok(V.parseFio2('0,4').warning, 'голое 0,4 без FiO2/доля — неоднозначно');
  assert.ok(V.parseFio2('140%').warning);
  assert.ok(V.parseFio2('10%').warning);
  assert.ok(V.parseFio2('много кислорода').warning);
  assert.deepEqual(V.parseFio2('21%'), { fraction: 0.21 });
  assert.deepEqual(V.parseFio2('100%'), { fraction: 1 });
});
test('режим: известные — как есть, неизвестные — other + исходная формулировка, не угадываются; other без mode_raw недопустим', () => {
  assert.deepEqual(V.normalizeMode('simv'), { mode: 'SIMV' });
  assert.deepEqual(V.normalizeMode('BiPAP'), { mode: 'other', mode_raw: 'BiPAP' });
  assert.deepEqual(V.normalizeMode(' Nasal CPAP '), { mode: 'other', mode_raw: 'Nasal CPAP' });
  bad(raw, { mode: 'other' }, /нужен mode_raw/);
  bad(raw, { mode: 'other', mode_raw: '  ' }, /нужен mode_raw/);
  bad(raw, { mode_raw: 'SIMV вручную' }, /mode_raw допустим только при mode other/);
  const o = raw(); Object.assign(o, V.normalizeMode('BiPAP'));
  assert.deepEqual(V.validateRaw(o, TEXT), []);
});
test('изменение между наблюдениями не создаёт действие врача; схема не подключена к движку и словарю', () => {
  const a = raw(); assert.ok(!('vent_changes' in a) && !('changed_by' in a) && a.kind === 'observation');
  const fs = require('fs'), path = require('path');
  for (const f of ['../case-builder.js', '../derive.js', '../rules-engine.js', '../extract/extract.js', '../../rules/pilot-rules.json']) assert.ok(!/vent-schema|vent-observation|respiratory_observations/.test(fs.readFileSync(path.join(__dirname, f), 'utf8')), f);
});
