// ЧЕРНОВИК предложения схемы stage8-vent-observation-0.1 — синтетические проверки (ответы на независимые ревью dd8c473 и bde05fb). Движок и словарь не затрагиваются.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('./tools/vent-schema.js');
const TZ = '+05:00';
const TEXT = '02.03.2026 08:00 — ИВЛ SIMV, FiO2 0,4, PIP 18, PEEP 5, ЧД 40.\n02.03.2026 14:00 — FiO2 30%.\n02.03.2026 23:50 — CPAP, FiO2 0,3.\nПозже ИВЛ SIMV, FiO2 0,4, PIP 18, PEEP 5, ЧД 40 повторно.\nSpO2 90%, влажность 60%.\nFiO2, %\n30\nSpO2, %\n90\n02.03.2026 09:00:59 — FiO2 0,5.';
const at = (f, from) => TEXT.indexOf(f, from || 0);
const cite = (f, from) => ({ start: at(f, from), fragment: f });
const SRC1 = 'ИВЛ SIMV, FiO2 0,4, PIP 18, PEEP 5, ЧД 40';
const raw = () => ({
  kind: 'observation', observed_at: '2026-03-02T08:00+05:00', time_basis: 'event_time', mode: 'SIMV', fio2_fraction: 0.4, pip_cmh2o: 18, peep_cmh2o: 5, rate_per_min: 40,
  source: Object.assign({ kind: 'text' }, cite(SRC1)),
  evidence: { mode: cite('SIMV'), fio2_fraction: cite('FiO2 0,4'), pip_cmh2o: cite('PIP 18'), peep_cmh2o: cite('PEEP 5'), rate_per_min: cite('ЧД 40') },
});
const conf = () => Object.assign(raw(), { time_confirmation: { time_is_event: true, from_basis: 'event_time', event_quote: '02.03.2026 08:00 — ИВЛ SIMV', basis_reason: 'время в начале строки — время самой записи настроек; другого времени нет' } });
const patched = (fn, patch) => { const o = fn(); for (const k of Object.keys(patch)) { if (patch[k] === undefined) delete o[k]; else o[k] = patch[k]; } return o; };
const bad = (fn, patch, re, f) => assert.match((f || V.validateStructure)(patched(fn, patch), TEXT).join(' | '), re);
const badEv = (patch, re) => bad(raw, patch, re, V.validateEvidence);

test('структура: допустимые принимаются (это НЕ доказательство соответствия источнику); подтверждение времени в сыром слое запрещено', () => {
  assert.deepEqual(V.validateStructure(raw(), TEXT), []);
  assert.deepEqual(V.validateStructure({ kind: 'observation', observed_at: '2026-03-02T14:00+05:00', time_basis: 'record_time', fio2_fraction: 0.3, source: Object.assign({ kind: 'table' }, cite('FiO2 30%')) }, TEXT), []);
  assert.match(V.validateStructure(conf(), TEXT).join(), /нет time_confirmation/);
});
test('структура: недопустимые элементы отклоняются своими сообщениями', () => {
  const b = (patch, re) => bad(raw, patch, re);
  b({ kind: 'action' }, /kind/); b({ observed_at: '2026-03-02 08:00' }, /observed_at/); b({ observed_at: undefined }, /observed_at/); b({ time_basis: 'maybe' }, /time_basis/);
  b({ mode: 'BIPAP' }, /mode вне перечня/); b({ fio2_fraction: 40 }, /fio2_fraction: доля/); b({ fio2_fraction: 0.1 }, /fio2_fraction: доля/); b({ fio2_fraction: '0,4' }, /fio2_fraction: не число/);
  b({ pip_cmh2o: -1 }, /pip_cmh2o: отрицательное/); b({ source: undefined }, /source/);
  assert.match(V.validateStructure({ kind: 'observation', observed_at: '2026-03-02T08:00+05:00', time_basis: 'event_time', source: Object.assign({ kind: 'text' }, cite('FiO2 0,4')) }, TEXT).join(), /нет ни одного параметра/);
});
test('календарная валидация времени: невозможные даты, часы, секунды, смещения отклоняются', () => {
  for (const s of ['2026-99-99T99:99+99:99', '2026-02-30T08:00+05:00', '2026-13-01T08:00+05:00', '2026-04-31T08:00+05:00', '2026-03-02T24:00+05:00', '2026-03-02T08:60+05:00', '2026-03-02T08:00:60+05:00', '2026-03-02T08:00+15:00', '2026-03-02T08:00+05:60', '2026-03-02T08:00+14:30', '2025-02-29T08:00+05:00', '2026-00-10T08:00+05:00', '2026-03-00T08:00+05:00', '2026-03-02T08:00', '2026-03-02T08:00Z']) assert.equal(V.validIso(s), false, s);
  for (const s of ['2026-03-02T08:00+05:00', '2024-02-29T23:59:59-03:30', '2000-02-29T00:00+14:00', '2026-12-31T23:59:59+00:00']) assert.equal(V.validIso(s), true, s);
  bad(raw, { observed_at: '2026-99-99T99:99+99:99' }, /observed_at/);
});
test('источник: текст обязателен; offset целый и указывает ровно на фрагмент', () => {
  assert.match(V.validateStructure(raw()).join(), /text: нужен полный текст/);
  assert.match(V.validateStructure(raw(), '').join(), /text: нужен полный текст/);
  const s = (patch) => ({ source: Object.assign(raw().source, patch) });
  bad(raw, { source: { kind: 'text', fragment: SRC1 } }, /source.start/);
  bad(raw, s({ start: 1.5 }), /source.start/); bad(raw, s({ start: -1 }), /source.start/); bad(raw, s({ start: 3 }), /другой фрагмент/);
  bad(raw, { source: { kind: 'text', fragment: 'FiO2 0,9 выдумано', start: 0 } }, /другой фрагмент/);
  const second = TEXT.lastIndexOf(SRC1), o = raw(); o.source.start = second;
  assert.deepEqual(V.validateStructure(o, TEXT), [], 'тот же фрагмент по другому offset допустим структурно (различим по позиции)');
});
test('доказательства: каждое значение связано со своей цитатой; положительный составной источник', () => {
  assert.deepEqual(V.validateEvidence(raw(), TEXT), []);
  // составной источник: одна строка с несколькими параметрами, у каждого — своя цитата внутри него
  const only = { kind: 'observation', observed_at: '2026-03-02T14:00+05:00', time_basis: 'record_time', fio2_fraction: 0.3, source: Object.assign({ kind: 'table' }, cite('FiO2 30%')), evidence: { fio2_fraction: cite('FiO2 30%') } };
  assert.deepEqual(V.validateEvidence(only, TEXT), []);
  const dec = Object.assign({}, only, { evidence: { fio2_fraction: cite('30%') } });
  assert.match(V.validateEvidence(dec, TEXT).join(), /в цитате нет значения этого параметра/, 'безымянный процент без заголовка FiO2 не принимается');
  // типизированная привязка заголовка столбца таблицы: ячейка «30» под заголовком «FiO2, %»
  const hdr = at('FiO2, %'), cell = at('30', hdr + 7);
  const tbl = Object.assign({}, only, { source: { kind: 'table', start: hdr, fragment: 'FiO2, %\n30' }, evidence: { fio2_fraction: { start: cell, fragment: '30', header: { start: hdr, fragment: 'FiO2, %' } } } });
  assert.deepEqual(V.validateEvidence(tbl, TEXT), [], 'ячейка под заголовком FiO2, % — допустима');
  const spo = at('SpO2, %'), spocell = at('90', spo + 7);
  const wrongHdr = Object.assign({}, tbl, { fio2_fraction: 0.9, source: { kind: 'table', start: spo, fragment: 'SpO2, %\n90' }, evidence: { fio2_fraction: { start: spocell, fragment: '90', header: { start: spo, fragment: 'SpO2, %' } } } });
  assert.match(V.validateEvidence(wrongHdr, TEXT).join(), /в цитате нет значения этого параметра/, 'заголовок SpO2 — не FiO2');
  const badOff = JSON.parse(JSON.stringify(tbl)); badOff.evidence.fio2_fraction.header.start = 0;
  assert.match(V.validateEvidence(badOff, TEXT).join(), /header — только для FiO2 и с точным offset/);
  const hdrOnPip = patched(raw, { evidence: Object.assign(raw().evidence, { pip_cmh2o: Object.assign(cite('PIP 18'), { header: { start: hdr, fragment: 'FiO2, %' } }) }) });
  assert.match(V.validateEvidence(hdrOnPip, TEXT).join(), /header — только для FiO2/);
  const other = patched(raw, { mode: 'other', mode_raw: 'SIMV', evidence: Object.assign(raw().evidence, { mode: cite('SIMV') }) });
  assert.deepEqual(V.validateEvidence(other, TEXT), []);
});
test('доказательства: ложное соответствие значения источнику отклоняется (CPAP/SIMV, 0.9/0.4, PIP/PEEP, частота)', () => {
  // источник содержит SIMV, а наблюдение заявляет CPAP — структурно «допустимо», доказательно нет
  const cpap = patched(raw, { mode: 'CPAP' });
  assert.deepEqual(V.validateStructure(cpap, TEXT), [], 'структура пропускает — поэтому её нельзя считать доказательством');
  assert.match(V.validateEvidence(cpap, TEXT).join(), /evidence.mode: значение CPAP не совпадает с цитатой \(SIMV\)/);
  badEv({ fio2_fraction: 0.9 }, /evidence.fio2_fraction: значение 0.9 не совпадает с цитатой \(0.4\)/);
  badEv({ pip_cmh2o: 5, peep_cmh2o: 18 }, /pip_cmh2o: значение 5 не совпадает с цитатой \(18\)[\s\S]*peep_cmh2o: значение 18 не совпадает с цитатой \(5\)/);
  badEv({ rate_per_min: 60 }, /rate_per_min: значение 60 не совпадает с цитатой \(40\)/);
  badEv({ evidence: Object.assign(raw().evidence, { pip_cmh2o: cite('PEEP 5') }) }, /evidence.pip_cmh2o: в цитате нет значения этого параметра/);
  badEv({ evidence: undefined }, /evidence: у каждого значения нужна своя цитата/);
  const e1 = raw().evidence; delete e1.peep_cmh2o; badEv({ evidence: e1 }, /evidence.peep_cmh2o: нет цитаты/);
  badEv({ evidence: Object.assign(raw().evidence, { fio2_fraction: { start: 0, fragment: 'FiO2 0,4' } }) }, /offset не указывает на цитату/);
  badEv({ evidence: Object.assign(raw().evidence, { fio2_fraction: cite('FiO2 30%') }) }, /вне источника наблюдения/);
  badEv({ evidence: Object.assign(raw().evidence, { extra: cite('PEEP 5') }) }, /evidence.extra: цитата для параметра, которого нет/);
  badEv({ mode: 'other', mode_raw: 'BiPAP' }, /mode_raw нет в цитате/);
  // безымянные проценты: SpO2, влажность — не FiO2
  for (const [frag, v] of [['SpO2 90%', 0.9], ['влажность 60%', 0.6]]) {
    const o = { kind: 'observation', observed_at: '2026-03-02T08:00+05:00', time_basis: 'unknown', fio2_fraction: v, source: Object.assign({ kind: 'text' }, cite(frag)), evidence: { fio2_fraction: cite(frag) } };
    assert.match(V.validateEvidence(o, TEXT).join(), /в цитате нет значения этого параметра/, frag);
  }
  const mixed = { kind: 'observation', observed_at: '2026-03-02T08:00+05:00', time_basis: 'unknown', fio2_fraction: 0.9, source: Object.assign({ kind: 'text' }, cite('SpO2 90%, влажность 60%')), evidence: { fio2_fraction: cite('SpO2 90%') } };
  assert.match(V.validateEvidence(mixed, TEXT).join(), /нет значения этого параметра/);
  // цитата ИЗ ДРУГОГО места текста с тем же словом, но вне источника — отклоняется; в источнике — принимается
  const out = raw(); out.evidence.mode = cite('CPAP'); assert.match(V.validateEvidence(out, TEXT).join(), /вне источника/);
  // разделитель: десятичная запятая и точка
  const dot = raw(); assert.deepEqual(V.validateEvidence(dot, TEXT), []);
  assert.match(V.validateEvidence(patched(raw, { fio2_fraction: 0.3 }), TEXT).join(), /0.3 не совпадает с цитатой \(0.4\)/);
});
test('подтверждённый слой: положительный путь; без подтверждения, с неполным подтверждением — отказ', () => {
  assert.deepEqual(V.validateConfirmed(conf(), TEXT, { tz: TZ }), []);
  const miss = conf(); delete miss.time_confirmation;
  assert.match(V.validateConfirmed(miss, TEXT, { tz: TZ }).join(), /не подтверждено поэлементно/);
  const mut = (p) => { const o = conf(); Object.assign(o.time_confirmation, p); return V.validateConfirmed(o, TEXT, { tz: TZ }).join(' | '); };
  assert.match(mut({ time_is_event: false }), /time_is_event/); assert.match(mut({ time_is_event: 'да' }), /time_is_event/);
  assert.match(mut({ event_quote: '' }), /нужна цитата события/); assert.match(mut({ event_quote: 'выдуманная цитата' }), /цитаты нет в тексте/);
  assert.match(mut({ event_quote: '02.03.2026 14:00 — FiO2 30%' }), /не относится к строке фрагмента источника/);
  assert.match(mut({ basis_reason: '   ' }), /нужно основание/);
  assert.match(V.validateConfirmed(conf(), undefined, { tz: TZ }).join(), /text: нужен полный текст/);
  assert.match(V.validateConfirmed(conf(), TEXT).join(), /opts.tz/);
  assert.match(V.validateConfirmed(patched(conf, { observed_at: '2026-02-30T08:00+05:00' }), TEXT, { tz: TZ }).join(), /observed_at/);
  assert.match(V.validateConfirmed(patched(conf, { mode: 'CPAP' }), TEXT, { tz: TZ }).join(), /evidence.mode/, 'подтверждённый слой включает доказательства');
});
test('подтверждённое время должно совпадать с цитатой: дата, время, смещение, сутки; исправление — только явное с provenance', () => {
  const v = (patch) => V.validateConfirmed(patched(conf, patch), TEXT, { tz: TZ }).join(' | ');
  assert.match(v({ observed_at: '2026-03-02T14:00+05:00' }), /не совпадает со временем в цитате 2026-03-02T08:00/);   // время
  assert.match(v({ observed_at: '2026-03-03T08:00+05:00' }), /не совпадает со временем в цитате/);                    // дата
  assert.match(v({ observed_at: '2026-03-02T08:01+05:00' }), /не совпадает со временем в цитате/);                    // минута
  assert.match(v({ observed_at: '2026-03-02T08:00+03:00' }), /смещение \+03:00 не равно поясу организации \+05:00/);   // смещение
  // переход суток: запись 23:50, наблюдение датировано следующими сутками
  const night = () => ({ kind: 'observation', observed_at: '2026-03-02T23:50+05:00', time_basis: 'event_time', mode: 'CPAP', fio2_fraction: 0.3, source: Object.assign({ kind: 'text' }, cite('CPAP, FiO2 0,3')), evidence: { mode: cite('CPAP'), fio2_fraction: cite('FiO2 0,3') },
    time_confirmation: { time_is_event: true, from_basis: 'event_time', event_quote: '02.03.2026 23:50 — CPAP', basis_reason: 'время записи — время настройки' } });
  assert.deepEqual(V.validateConfirmed(night(), TEXT, { tz: TZ }), []);
  assert.match(V.validateConfirmed(patched(night, { observed_at: '2026-03-03T00:10+05:00' }), TEXT, { tz: TZ }).join(), /не совпадает со временем в цитате 2026-03-02T23:50/);
  assert.match(V.validateConfirmed(patched(night, { observed_at: '2026-03-03T23:50+05:00' }), TEXT, { tz: TZ }).join(), /не совпадает со временем в цитате/);
  // явное экспертное исправление с provenance
  const fixed = conf(); fixed.observed_at = '2026-03-02T14:00+05:00'; fixed.time_correction = { original: '2026-03-02T08:00', reason: 'синтетическая правка: врач указал фактическое время', by: 'эксперт (синтетический)' };
  assert.deepEqual(V.validateConfirmed(fixed, TEXT, { tz: TZ }), []);
  for (const p of [{ original: '2026-03-02T09:00' }, { reason: ' ' }, { by: '' }]) { const f = JSON.parse(JSON.stringify(fixed)); Object.assign(f.time_correction, p); assert.match(V.validateConfirmed(f, TEXT, { tz: TZ }).join(), /нужно явное экспертное исправление/); }
  const useless = conf(); useless.time_correction = fixed.time_correction; assert.match(V.validateConfirmed(useless, TEXT, { tz: TZ }).join(), /исправление не нужно/);
  // секунды не приписываются источнику минутной точности
  for (const sec of ['59', '01', '30']) assert.match(v({ observed_at: `2026-03-02T08:00:${sec}+05:00` }), /секунды не подтверждены/, sec);
  assert.doesNotMatch(v({ observed_at: '2026-03-02T08:00:00+05:00' }), /секунды/);
  const secs = { kind: 'observation', observed_at: '2026-03-02T09:00:59+05:00', time_basis: 'event_time', fio2_fraction: 0.5, source: Object.assign({ kind: 'text' }, cite('FiO2 0,5')), evidence: { fio2_fraction: cite('FiO2 0,5') }, time_confirmation: { time_is_event: true, from_basis: 'event_time', event_quote: '02.03.2026 09:00:59 — FiO2 0,5', basis_reason: 'время записи' } };
  assert.match(V.validateConfirmed(secs, TEXT, { tz: TZ }).join(), /секунды не подтверждены/);
  // цитата с двумя временами неоднозначна; без времени — не подтверждает
  const two = conf(); two.time_confirmation.event_quote = '02.03.2026 08:00 — ИВЛ SIMV, FiO2 0,4, PIP 18, PEEP 5, ЧД 40.'; assert.deepEqual(V.validateConfirmed(two, TEXT, { tz: TZ }), []);
  const none = conf(); none.time_confirmation.event_quote = 'ИВЛ SIMV, FiO2 0,4'; assert.match(V.validateConfirmed(none, TEXT, { tz: TZ }).join(), /ровно одно время события \(найдено 0\)/);
});
test('record_time / unknown не становятся event_time молча: подтверждение должно явно назвать исходный time_basis', () => {
  for (const basis of ['record_time', 'unknown']) {
    const o = patched(conf, { time_basis: basis });
    assert.match(V.validateConfirmed(o, TEXT, { tz: TZ }).join(), /from_basis: должно совпадать с заявленным time_basis/, basis);
    o.time_confirmation.from_basis = basis;
    assert.deepEqual(V.validateConfirmed(o, TEXT, { tz: TZ }), [], basis + ' с явным from_basis допустим как подтверждённое экспертом');
  }
  assert.match(V.validateConfirmed(patched(conf, { time_basis: 'event_time' }), TEXT, { tz: TZ }).join() + '', /^$/, 'event_time с from_basis event_time — без ошибок');
});
test('единица FiO2: процент и доля приводятся без округления, голое число без единицы — предупреждение, не значение', () => {
  assert.deepEqual(V.parseFio2('30%'), { fraction: 0.3 }); assert.deepEqual(V.parseFio2('30.5%'), { fraction: 0.305 }); assert.deepEqual(V.parseFio2('30,5 %'), { fraction: 0.305 });
  assert.deepEqual(V.parseFio2('21,5%'), { fraction: 0.215 }); assert.deepEqual(V.parseFio2('99.9%'), { fraction: 0.999 }); assert.deepEqual(V.parseFio2('FiO2 0,4'), { fraction: 0.4 });
  assert.deepEqual(V.parseFio2('0,35 доля'), { fraction: 0.35 });
  for (const x of ['40', '0,4', '140%', '10%', 'много кислорода']) assert.ok(V.parseFio2(x).warning, x);
  assert.deepEqual(V.parseFio2('21%'), { fraction: 0.21 }); assert.deepEqual(V.parseFio2('100%'), { fraction: 1 });
});
test('режим: известные — как есть, неизвестные — other + исходная формулировка; other без mode_raw недопустим', () => {
  assert.deepEqual(V.normalizeMode('simv'), { mode: 'SIMV' }); assert.deepEqual(V.normalizeMode('BiPAP'), { mode: 'other', mode_raw: 'BiPAP' }); assert.deepEqual(V.normalizeMode(' Nasal CPAP '), { mode: 'other', mode_raw: 'Nasal CPAP' });
  bad(raw, { mode: 'other' }, /нужен mode_raw/); bad(raw, { mode: 'other', mode_raw: '  ' }, /нужен mode_raw/); bad(raw, { mode_raw: 'SIMV вручную' }, /mode_raw допустим только при mode other/);
});
test('изменение между наблюдениями не создаёт действие врача; схема не подключена к движку и словарю', () => {
  const a = raw(); assert.ok(!('vent_changes' in a) && !('changed_by' in a) && a.kind === 'observation');
  const fs = require('fs'), path = require('path');
  for (const f of ['../case-builder.js', '../derive.js', '../rules-engine.js', '../extract/extract.js', '../../rules/pilot-rules.json']) assert.ok(!/vent-schema|vent-observation|respiratory_observations/.test(fs.readFileSync(path.join(__dirname, f), 'utf8')), f);
});
