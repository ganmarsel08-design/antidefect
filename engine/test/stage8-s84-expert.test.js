// Этап 8, S8-4: версионированная suite с вручную заданными синтетическими действиями эксперта (fixtures/stage8/s84/expert-actions.json).
// Не меняет и не заменяет замороженные stage7-* и stage8eq-*. Только синтетические данные.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const CB = require('../case-builder.js');
const V = require('../expert-view.js');
const D = require('./tools/s84-diagnostics.js');
const R = require('./tools/s84-expert-driver.js');
const TZ = '+05:00';
const env = { RulesEngine: require('../rules-engine.js'), Derive: require('../derive.js'), db: require('../../rules/pilot-rules.json'), expertDecisions: require('../../rules/expert-decisions.json') };
let k = 0; const now = () => new Date(Date.UTC(2026, 10, 20, 9, 0, k++)).toISOString();
const sess = h => CB.createSession({ extraction: X.extract(h.text, { tz: TZ, documentId: h.id }), actor: 'эксперт (синтетический)', now });
const H = id => D.EX.histories.find(h => h.id === id);
const labels = v => v.rules.map(r => [r.rule_id, r.label]);
// пересечения S8-4 с S8-1/2/5 — ровно перечисленные отличия (свойство, rule_id/поле, было → стало), по истории и варианту (stage7-control-expected.json)
const nul = x => (x === undefined ? null : x);
const NEC3 = [['data', 'antibiotics_started', true, null], ['label', 'RDS-008', 'недостаточно данных', 'применимость не установлена'], ['label', 'NEC-007', 'неоднозначность', 'применимость не установлена'], ['shown', 'RDS-008', true, false]];
const S8_OTHER = {
  'СИН-НЭК-03|A': NEC3, 'СИН-НЭК-03|B': NEC3,
  'СИН-СЕП-01|': [['data', 'sample_site', 'separate_vein', null]],
  'СИН-СЕП-03|': [['data', 'immunoglobulin_given', true, null], ['label', 'SEP-003', 'неоднозначность', 'применимость не установлена']],
};

function variantsOf(h) { const t = D.TE.histories.find(x => x.id === h.id); return t.variants ? Object.keys(t.variants).map((v, i) => [v, i, t.variants[v]]) : [[null, 0, t]]; }
function engineDiff(h, v, ref, b) {
  const view = V.view(env, b, [h.protocol]), d = [];
  for (const f of [...new Set([...Object.keys(b.case.data), ...Object.keys(ref.input)])].sort()) if (JSON.stringify(b.case.data[f]) !== JSON.stringify(ref.input[f])) d.push(['data', f, nul(ref.input[f]), nul(b.case.data[f])]);
  const A = Object.fromEntries(ref.all_rules.map(r => [r.rule_id, r.label])), B = Object.fromEntries(view.rules.map(r => [r.rule_id, r.label]));
  if (Object.keys(A).length !== ref.all_rules.length || Object.keys(B).length !== view.rules.length) d.push(['дубли правил']);
  for (const k of [...new Set([...Object.keys(A), ...Object.keys(B)])].sort((x, y) => (ref.all_rules.findIndex(r => r.rule_id === x) - ref.all_rules.findIndex(r => r.rule_id === y)))) if (A[k] !== B[k]) d.push(['label', k, nul(A[k]), nul(B[k])]);
  const sa = ref.shown_by_default.map(r => r.rule_id), sb = view.shown.map(r => r.rule_id);
  for (const k of [...new Set([...sa, ...sb])]) if (sa.includes(k) !== sb.includes(k)) d.push(['shown', k, sa.includes(k), sb.includes(k)]);
  if (JSON.stringify(sa.filter(k => sb.includes(k))) !== JSON.stringify(sb.filter(k => sa.includes(k)))) d.push(['порядок показанных правил']);
  if (JSON.stringify(view.ui_warnings) !== JSON.stringify(ref.ui_warnings)) d.push(['warn', JSON.stringify(ref.ui_warnings), JSON.stringify(view.ui_warnings)]);
  return d;
}

test('действия эксперта покрывают ровно рисковые времена каждой истории: тот же набор поле#элемент, без дублей и пропусков, по каждому варианту', () => {
  const key = (f, i) => f + '#' + (i === undefined || i === null ? 0 : i);
  for (const h of D.EX.histories) {
    const need = [];
    for (const x of D.risky(h)) for (const b of x.risky) need.push(key(x.field, b.index));
    const { actions } = R.forHistory(h, undefined);
    const own = actions.map(a => key(a.field, a.index));
    const all = (R.ACT.choices || {})[h.id] || [];
    // пункты выбора (варианты A/B): каждый вариант выбирает ровно один элемент поля; число вариантов = число таких элементов
    assert.equal(new Set(all.map(c => c.variant)).size, all.length, h.id + ': вариант выбора повторяется');
    const have = [...own, ...all.map(c => key(c.field, c.index))];
    assert.deepEqual([...have].sort(), [...need].sort(), h.id + ': набор действий ≠ набору рисковых времён');
    assert.equal(new Set(have).size, have.length, h.id + ': дубли действий');
    for (const [v] of variantsOf(h)) { const { choices } = R.forHistory(h, v); assert.equal(choices.length, all.length ? 1 : 0, h.id + ' / ' + v + ': ровно одно действие выбора'); }
  }
});

for (const h of D.EX.histories) for (const [v, i, ref] of variantsOf(h)) {
  const tag = h.id + (v ? ' / вариант ' + v : '');
  test(`${tag}: ДО подтверждения времена записи не переданы и проверка не завершена; ПОСЛЕ действий эксперта — завершена`, () => {
    const s = sess(h);
    // ДО: всё, кроме рисковых времён, как врач; рисковые не трогаем
    for (const it of s.items) if (CB.needsChoice(it.candidate)) CB.choose(s, it.candidate.id, i);
    for (const it of s.items) if (it.candidate.critical && it.status === CB.STATUS.NEW && !CB.needsTimeConfirm(it)) CB.confirm(s, it.candidate.id);
    for (const g of [...new Set(s.items.map(x => x.candidate.group))]) CB.confirmGroup(s, g);
    const before = CB.build(s);
    assert.equal(before.completeness.complete, false, 'до подтверждения времени проверка не завершена');
    for (const it of s.items) if (CB.needsTimeConfirm(it)) assert.ok(!(it.candidate.field in before.case.data) || it.status !== CB.STATUS.OK, it.candidate.field + ' не передан до подтверждения');
    const s2 = sess(h); const r = R.review(s2, h, v, i);
    assert.deepEqual(r.errors, [], 'действия эксперта корректны');
    const after = CB.build(s2);
    assert.equal(after.completeness.complete, true, 'после действий эксперта проверка завершена');
  });
  test(`${tag}: движок = технический эталон (кроме утверждённых S8-1/2/5)`, () => {
    const s = sess(h); const r = R.review(s, h, v, i); assert.deepEqual(r.errors, []);
    assert.deepEqual(engineDiff(h, v, ref, CB.build(s)), S8_OTHER[h.id + '|' + (v || '')] || [], 'расхождения с эталоном — ровно утверждённые S8-1/2/5');
  });
  test(`${tag}: каждое подтверждённое время записано в журнал с основанием; цитата события есть в тексте`, () => {
    const s = sess(h); R.review(s, h, v, i);
    const logged = s.journal.filter(j => j.time_confirmation);
    assert.ok(logged.length > 0);
    for (const j of logged) assert.ok(JSON.stringify(j.time_confirmation).length > 20, j.field + ': основание в журнале');
    for (const a of R.forHistory(h, v).actions) assert.ok(h.text.includes(a.event_quote), a.field);
  });
}

test('неверная цитата, чужая строка, неверное время, пустое основание, лишний элемент — отклоняются до применения', () => {
  const h = H('СИН-РДС-01'); const s = sess(h); const it = s.items.find(x => x.candidate.field === 'blood_gases'); const c = it.candidate; const e0 = CB.riskyElems(c)[0];
  const ok = R.forHistory(h).actions.find(a => a.field === 'blood_gases' && a.index === 0);
  assert.equal(R.problem(ok, h, c, e0), null);
  assert.match(R.problem(Object.assign({}, ok, { event_quote: 'такой записи нет в истории' }), h, c, e0), /нет в тексте/);
  assert.match(R.problem(Object.assign({}, ok, { event_quote: '02.03.2026 14:00 — pH 7,44' }), h, c, e0), /не относится/);
  assert.match(R.problem(Object.assign({}, ok, { event_time: '2026-03-02T09:00+05:00' }), h, c, e0), /не совпадает/);
  assert.match(R.problem(Object.assign({}, ok, { basis: '  ' }), h, c, e0), /основание/);
  assert.match(R.problem(null, h, c, e0), /нет действия/);
});
test('реальный API: без основания, с неверным номером элемента или временем — отказ; результат не передаётся', () => {
  const h = H('СИН-РДС-01'); const s = sess(h); const it = s.items.find(x => x.candidate.field === 'blood_gases');
  assert.throws(() => CB.confirm(s, it.candidate.id), /подтвердите|основание|элемент|поэлементно/);
  assert.throws(() => CB.confirm(s, it.candidate.id, { items: [{ index: 9, at: '2026-03-02T08:00+05:00', timeIsEvent: true, basisReason: 'x' }] }), /не требует|не существует|элемент/);
  assert.throws(() => CB.confirm(s, it.candidate.id, { items: [{ index: 0, at: '2026-03-02T08:00+05:00', timeIsEvent: true, basisReason: '   ' }] }), /основание|поэлементно|элемент/);
  assert.notEqual(it.status, CB.STATUS.OK);
  assert.ok(!('blood_gases' in CB.build(s).case.data));
});
test('отказ от элемента: отклонённый элемент не передаётся, остальные — с основанием; полный отказ требует отклонить сведение целиком', () => {
  const h = H('СИН-РДС-01'); const s = sess(h); const it = s.items.find(x => x.candidate.field === 'blood_gases'); const r = CB.riskyElems(it.candidate);
  assert.equal(r.length, 2);
  const A = R.forHistory(h).actions.filter(a => a.field === 'blood_gases');
  CB.confirm(s, it.candidate.id, { items: [{ index: 0, at: r[0].at, timeIsEvent: true, basisReason: A[0].basis }, { index: 1, at: r[1].at, reject: true, reason: 'элемент №2 отклонён экспертом: значение не относится к этой оценке' }] });
  assert.equal(it.status, CB.STATUS.OK);
  assert.throws(() => CB.confirm(s, it.candidate.id, { items: [{ index: 0, at: r[0].at, reject: true, reason: 'а' }, { index: 1, at: r[1].at, reject: true, reason: 'б' }] }), /отклонены все/);
  const b = CB.build(s); const src = b.case.sources.blood_gases;
  assert.ok(src, 'источник есть'); assert.ok(JSON.stringify(src).includes('отклонён'), 'отказ виден в источнике');
});
test('исправление значения со временем записи: без основания нельзя, с основанием — в журнале', () => {
  const h = H('СИН-НЭК-01'); const s = sess(h); const it = s.items.find(x => x.candidate.field === 'enteral_feeding_stopped_at');
  assert.throws(() => CB.edit(s, it.candidate.id, '2026-04-13T10:35+05:00'), /основание|подтвердите|причин/);
  CB.edit(s, it.candidate.id, '2026-04-13T10:35+05:00', { reason: 'время кормления уточнено по листу наблюдения (синтетическое основание)' });
  assert.equal(it.status, CB.STATUS.EDITED);
  assert.ok(s.journal.at(-1).time_confirmation, 'основание в журнале');
});

test('одиночное время записи (СЕП-01, blood_culture_drawn_at): без явного подтверждения и без основания — отказ; с заданным действием — принято', () => {
  const h = H('СИН-СЕП-01'), s = sess(h);
  for (const it of s.items) if (CB.needsChoice(it.candidate)) CB.choose(s, it.candidate.id, 0);
  const it = s.items.find(i => i.candidate.field === 'blood_culture_drawn_at');
  assert.ok(it && CB.needsTimeConfirm(it) && !CB.riskyElems(it.candidate).length, 'одиночное рисковое время');
  assert.throws(() => CB.confirm(s, it.candidate.id), /подтвердите явно/);
  assert.throws(() => CB.confirm(s, it.candidate.id, { timeIsEvent: true }), /не указано основание/);
  assert.throws(() => CB.confirm(s, it.candidate.id, { timeIsEvent: true, basisReason: '   ' }), /не указано основание/);
  assert.notEqual(it.status, CB.STATUS.OK);
  const a = R.ACT.histories[h.id].find(x => x.field === 'blood_culture_drawn_at');
  assert.equal(R.problem(a, h, it.candidate, null), null);
  CB.confirm(s, it.candidate.id, { timeIsEvent: true, basisReason: a.basis });
  assert.equal(it.status, CB.STATUS.OK);
  assert.equal(it.time_confirmation.reason, a.basis);
});

test('поэлементно: неверное время элемента, пропуск элемента и пустое основание отклоняются своими сообщениями; ничего не передаётся', () => {
  const h = H('СИН-РДС-01'), s = sess(h), it = s.items.find(x => x.candidate.field === 'blood_gases');
  const r = CB.riskyElems(it.candidate), acts = R.ACT.histories[h.id].filter(a => a.field === 'blood_gases');
  assert.ok(r.length >= 2 && acts.length === r.length);
  const good = i => ({ index: r[i].index, at: r[i].at, timeIsEvent: true, basisReason: acts[i].basis });
  assert.throws(() => CB.confirm(s, it.candidate.id, { items: [good(0), Object.assign(good(1), { at: '1999-01-01T00:00+05:00' })] }), /время элемента не совпадает/);
  assert.throws(() => CB.confirm(s, it.candidate.id, { items: [good(0)] }), /не подтверждён как время события/);
  assert.throws(() => CB.confirm(s, it.candidate.id, { items: [good(0), Object.assign(good(1), { timeIsEvent: false })] }), /не подтверждён как время события/);
  assert.throws(() => CB.confirm(s, it.candidate.id, { items: [good(0), Object.assign(good(1), { basisReason: '' })] }), /не указано основание/);
  assert.throws(() => CB.confirm(s, it.candidate.id, { items: [good(0), good(1), { index: 99, at: r[0].at, timeIsEvent: true, basisReason: 'x' }] }), /не требует|не существует|элемент/);
  assert.notEqual(it.status, CB.STATUS.OK);
  assert.ok(!('blood_gases' in CB.build(s).case.data));
  CB.confirm(s, it.candidate.id, { items: r.map((_, i) => good(i)) });
  assert.equal(it.status, CB.STATUS.OK);
});

test('отклонение элемента: несуществующий номер и неверное время отклоняемого элемента — отказ', () => {
  const h = H('СИН-РДС-01'), s = sess(h), it = s.items.find(x => x.candidate.field === 'blood_gases');
  const r = CB.riskyElems(it.candidate);
  assert.throws(() => CB.confirm(s, it.candidate.id, { items: [{ index: 99, at: r[0].at, reject: true, reason: 'синтетическая причина' }] }), /не существует/);
  assert.throws(() => CB.confirm(s, it.candidate.id, { items: [{ index: 0, at: '1999-01-01T00:00+05:00', reject: true, reason: 'синтетическая причина' }] }), /время элемента не совпадает/);
  assert.notEqual(it.status, CB.STATUS.OK);
});

test('сравнение с эталоном не маскирует посторонние изменения: правило с общим началом названия, порядок и предупреждения', () => {
  const h = H('СИН-РДС-01'), [, i, ref] = variantsOf(h)[0];
  const s = sess(h); R.review(s, h, null, i); const b = CB.build(s);
  assert.deepEqual(engineDiff(h, null, ref, b), []);
  const r2 = JSON.parse(JSON.stringify(ref)); r2.all_rules[0].label = 'метки правил подменены';
  assert.deepEqual(engineDiff(h, null, r2, b).map(x => x[0] + ':' + x[1]), ['label:' + ref.all_rules[0].rule_id]);
  const r3 = JSON.parse(JSON.stringify(ref)); r3.shown_by_default.reverse();
  if (r3.shown_by_default.length > 1) assert.ok(engineDiff(h, null, r3, b).some(x => x[0] === 'порядок показанных правил'));
  const r4 = JSON.parse(JSON.stringify(ref)); r4.input.weight_kg = (r4.input.weight_kg || 1) + 1;
  assert.deepEqual(engineDiff(h, null, r4, b).map(x => x[0] + ':' + x[1]), ['data:weight_kg']);
});
test('покрытие действий: лишнее, дублирующее или пропущенное действие меняет набор', () => {
  const key = (f, i) => f + '#' + (i === undefined ? 0 : i);
  const h = H('СИН-РДС-01'), { actions } = R.forHistory(h, undefined);
  const need = D.risky(h).flatMap(x => x.risky.map(b => key(x.field, b.index === null ? 0 : b.index))).sort();
  const own = actions.map(a => key(a.field, a.index));
  assert.deepEqual([...own].sort(), need);
  assert.notDeepEqual([...own, own[0]].sort(), need); assert.notDeepEqual(own.slice(1).sort(), need);
});
