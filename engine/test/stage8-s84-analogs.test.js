// Этап 8, S8-4: аналоги четырёх тестов этапа 7 без S8-4-версии (частичный анализ, скрытие RDS-008, SEP-006, НЭК-03 без выбора).
// Время записи подтверждается ТОЛЬКО заданными вручную действиями эксперта (fixtures/stage8/s84/expert-actions.json) через проверяющий водитель.
// Все прежние утверждения сохранены; добавлены состояния ДО подтверждения, ПОСЛЕ, при неверной цитате. Только синтетические данные.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const CB = require('../case-builder.js');
const V = require('../expert-view.js');
const RulesEngine = require('../rules-engine.js');
const D = require('./tools/s84-diagnostics.js');
const R = require('./tools/s84-expert-driver.js');
const db = require('../../rules/pilot-rules.json');
const ed = require('../../rules/expert-decisions.json');
const env = { RulesEngine, Derive: require('../derive.js'), db, expertDecisions: ed };
const TZ = '+05:00';
let k = 0; const now = () => new Date(Date.UTC(2026, 10, 20, 9, 0, k++)).toISOString();
const H = id => D.EX.histories.find(h => h.id === id);
const TE = id => D.TE.histories.find(x => x.id === id);
const sess = h => CB.createSession({ extraction: X.extract(h.text, { tz: TZ, documentId: h.id }), actor: 'эксперт (синтетический)', now });
const labels = v => v.rules.map(r => [r.rule_id, r.label]);
const item = (s, f) => s.items.find(i => i.candidate.field === f);
const reviewAll = (s, pick) => { // как врач, но время записи — только по заданным действиям; неверное действие → ошибка
  const h = s.__h; const r = R.review(s, h, undefined, pick || 0); assert.deepEqual(r.errors, []); return r;
};
/** Подтвердить одно сведение по заданному действию эксперта (с проверкой водителем). */
function confirmByAction(s, h, field) {
  const it = item(s, field), c = it.candidate;
  if (!CB.needsTimeConfirm(it)) return CB.confirm(s, c.id);
  const mine = R.forHistory(h).actions.filter(a => a.field === field), r = CB.riskyElems(c);
  if (r.length) {
    const items = r.map(e => { const a = mine.find(x => x.index === e.index); assert.equal(R.problem(a, h, c, e), null, field); return { index: e.index, at: e.at, timeIsEvent: true, basisReason: a.basis }; });
    return CB.confirm(s, c.id, { items });
  }
  const a = mine.find(x => x.index === undefined); assert.equal(R.problem(a, h, c, null), null, field);
  return CB.confirm(s, c.id, { timeIsEvent: true, basisReason: a.basis });
}
const mk = id => { const h = H(id), s = sess(h); s.__h = h; return [h, s]; };

test('частичный анализ по подтверждённому: ДО — нет соответствий и итога; ПОСЛЕ трёх действий эксперта — RDS-008 «соответствие», итога нет, не равен полному эталону', () => {
  const [h, s] = mk('СИН-СЕП-01'), t = TE(h.id);
  const v0 = V.view(env, CB.build(s), ['Сепсис']);
  assert.equal(v0.partial, true); assert.equal(v0.counts['соответствие'] || 0, 0);
  assert.notDeepEqual(labels(v0), t.all_rules.map(r => [r.rule_id, r.label]));
  for (const f of ['antibiotics_started', 'blood_culture_drawn_at', 'first_abx_dose_administered_at']) confirmByAction(s, h, f);
  const v1 = V.view(env, CB.build(s), ['Сепсис']);
  assert.equal(v1.partial, true);
  assert.notEqual(v0.rules.find(r => r.rule_id === 'RDS-008').label, 'соответствие');
  assert.equal(v1.rules.find(r => r.rule_id === 'RDS-008').label, 'соответствие');
  assert.notDeepEqual(labels(v1), t.all_rules.map(r => [r.rule_id, r.label]));
  assert.equal(v1.final_conclusion, null);
});
test('частичный анализ: неверная цитата в действии отклоняется, значение не передаётся, RDS-008 не меняется', () => {
  const [h, s] = mk('СИН-СЕП-01'), it = item(s, 'blood_culture_drawn_at');
  const a = R.forHistory(h).actions.find(x => x.field === 'blood_culture_drawn_at');
  assert.match(R.problem(Object.assign({}, a, { event_quote: 'такой записи нет в истории' }), h, it.candidate, null), /нет в тексте/);
  assert.match(R.problem(Object.assign({}, a, { basis: ' ' }), h, it.candidate, null), /основание/);
  assert.throws(() => CB.confirm(s, it.candidate.id), undefined, 'без явного подтверждения времени записи confirm отклоняется');
  assert.ok(!('blood_culture_drawn_at' in CB.build(s).case.data));
});

test('скрытие правил: RDS-008 в истории сепсиса показывается после действий эксперта; скрытые — только неопределённые чужого протокола; число = эталону', () => {
  const [h, s] = mk('СИН-СЕП-02');
  const before = CB.build(s); assert.equal(before.completeness.complete, false);
  reviewAll(s);
  const b = CB.build(s); assert.equal(b.completeness.complete, true);
  const v = V.view(env, b, ['Сепсис']);
  assert.ok(v.shown.some(r => r.rule_id === 'RDS-008'));
  assert.ok(v.hidden.every(r => r.applicability === 'не_определено' && !r.rule_id.startsWith('SEP')));
  assert.equal(v.hidden.length, TE(h.id).hidden_cross_protocol_undetermined.count);
});
test('скрытие правил: до подтверждения времени показания набор показанных правил отличается от итогового (время не передано)', () => {
  const [h, s] = mk('СИН-СЕП-02');
  assert.ok(!('sepsis_indication_identified_at' in CB.build(s).case.data));
  reviewAll(s);
  assert.ok('sepsis_indication_identified_at' in CB.build(s).case.data);
});

test('SEP-006 без постнатального возраста: после действий эксперта и отказа от возраста — предупреждение, исход движка не переписан, метка = эталон интерфейса', () => {
  const [h, s] = mk('СИН-СЕП-01'); reviewAll(s);
  CB.reject(s, item(s, 'postnatal_age_days').candidate.id);
  const b = CB.build(s), v = V.view(env, b, ['Сепсис']);
  const raw = RulesEngine.evaluate(db, b.case, { expert_decisions: ed }).results.find(r => r.rule_id === 'SEP-006');
  assert.equal(v.rules.find(r => r.rule_id === 'SEP-006').observation, raw.observation);
  assert.deepEqual(v.ui_warnings.map(w => w.text), [V.SEP006_NO_AGE]);
  assert.equal(v.rules.find(r => r.rule_id === 'SEP-006').label, D.TE.ui_test_variants[0].sep006);
});
test('SEP-006: без подтверждения времени записи проверка не завершена, а с возрастом и действиями — предупреждения нет', () => {
  const [h, s] = mk('СИН-СЕП-01');
  assert.equal(CB.build(s).completeness.complete, false);
  reviewAll(s);
  const v = V.view(env, CB.build(s), ['Сепсис']);
  assert.deepEqual(v.ui_warnings.map(w => w.text).filter(x => x === V.SEP006_NO_AGE), []);
});

test('НЭК-03 без выбора врача: поле не передаётся; альтернативы NEC-003; выбор варианта по заданному действию меняет состояние', () => {
  const [h, s] = mk('СИН-НЭК-03');
  for (const it of s.items) if (!CB.needsChoice(it.candidate) && it.candidate.critical && !CB.needsTimeConfirm(it)) CB.confirm(s, it.candidate.id);
  for (const g of [...new Set(s.items.map(i => i.candidate.group))]) CB.confirmGroup(s, g);
  const b = CB.build(s);
  assert.equal(b.completeness.complete, false);
  assert.ok(!('gi_passage_restored' in b.case.data));
  const alts = V.timelineAlternatives(env, s, CB, ['НЭК']);
  assert.equal(alts.length, 1); assert.equal(alts[0].field, 'gi_passage_restored');
  assert.deepEqual(alts[0].variants.find(x => x.value === true).changed.find(c => c.rule_id === 'NEC-003').label, 'неприменимо');
  assert.match(alts[0].limitation, /одно значение/);
  // после выбора по заданному действию (вариант A) поле передаётся
  const ch = R.forHistory(h, 'A').choices.find(x => x.field === 'gi_passage_restored') || R.forHistory(h).choices[0];
  assert.ok(ch, 'в действиях эксперта задан выбор варианта');
  const r = R.review(s, h, ch.variant, ch.index); assert.deepEqual(r.errors, []);
  assert.ok('gi_passage_restored' in CB.build(s).case.data);
});
