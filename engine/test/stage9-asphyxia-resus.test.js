// Протоколы «Асфиксия при рождении» и «Реанимация новорождённых» (№180 от 17.03.2023), правила ASF-001–005, REA-001–005.
// Синтетическая история СИН-АСФ-01 и её варианты: извлечение (только при отмеченных протоколах), вычисляемые интервалы,
// результаты правил. Пилотные правила и извлечение без отмеченных новых протоколов не меняются.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const X = require('../extract/extract.js');
const XE = require('../extract/extract-ext.js');
const XD = require('../ext-derive.js');
const CB = require('../case-builder.js');
const V = require('../expert-view.js');
const CAT = require('../../rules/protocols-catalog.json');
const EXT = require('../../rules/ext-rules.json');
const env = { RulesEngine: require('../rules-engine.js'), Derive: require('../derive.js'), db: require('../../rules/pilot-rules.json'), expertDecisions: require('../../rules/expert-decisions.json'), extDb: EXT, catalog: CAT, ExtDerive: XD };
const BASE = fs.readFileSync(path.join(__dirname, 'fixtures/stage9/sin-asf-01.txt'), 'utf8');
const EXG = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage7/stage7-extraction-gold.json'), 'utf8'));
const IDS = ['asfiksiya-pri-rozhdenii', 'reanimaciya-novorozhdennyh'];

function run(text, prots = ['Асфиксия', 'Реанимация']) {
  const ex = X.extract(text, { tz: '+05:00', documentId: 'тест', ext: XE.forProtocols(IDS) });
  const s = CB.createSession({ extraction: ex, actor: 'тест' });
  for (const it of s.items) if (CB.needsChoice(it.candidate)) CB.choose(s, it.candidate.id, 0);
  for (const it of s.items) {
    if (it.status !== CB.STATUS.NEW) continue;
    const els = CB.riskyElems(it.candidate);
    if (els.length) CB.confirm(s, it.candidate.id, { items: els.map(e => ({ index: e.index, at: e.at, timeIsEvent: true, basisReason: 'тест: время события' })) });
    else if (CB.needsTimeConfirm(it)) CB.confirm(s, it.candidate.id, { timeIsEvent: true, basisReason: 'тест: время события' });
    else CB.confirm(s, it.candidate.id);
  }
  const b = CB.build(s);
  const v = V.view(env, b, prots);
  return { ex, b, v, L: Object.fromEntries(v.rules.filter(r => /^(ASF|REA)-/.test(r.rule_id)).map(r => [r.rule_id, r.label])) };
}

test('СИН-АСФ-01: извлечены время рождения, КОС из артерии пуповины, гипотермия, согревание, эпинефрин, О2, болюс', () => {
  const { ex } = run(BASE);
  const v = Object.fromEntries(ex.candidates.map(c => [c.field, c.value]));
  assert.equal(v.birth_at, '2026-08-12T03:15+05:00');
  assert.equal(v.cord_blood_gas_at, '2026-08-12T03:30+05:00');
  assert.equal(v.hypothermia_started_at, '2026-08-12T07:40+05:00');
  assert.equal(v.rewarming_started_at, '2026-08-15T07:40+05:00');
  assert.deepEqual([v.asphyxia_diagnosed, v.therapeutic_hypothermia, v.hypothermia_criteria_documented, v.resuscitation_needed], [true, true, true, true]);
  assert.deepEqual([v.epinephrine_iv_dose_mcg_kg, v.initial_ventilation_o2_percent, v.volume_bolus_ml_kg], [20, 21, 10]);
  // время записи «ДД.ММ.ГГГГ ЧЧ:ММ — событие» — как в пилоте: не время события без явного подтверждения врача
  assert.equal(ex.candidates.find(c => c.field === 'hypothermia_started_at').time_basis, 'unknown');
  assert.equal(ex.candidates.find(c => c.field === 'birth_at').time_basis, 'event_time');
});
test('СИН-АСФ-01: все правила асфиксии — соответствие; REA-001 и REA-004 неприменимы (реанимация была, срок 39 нед)', () => {
  const { L, v } = run(BASE);
  assert.deepEqual(L, { 'ASF-001': 'соответствие', 'ASF-002': 'соответствие', 'ASF-003': 'соответствие', 'ASF-004': 'соответствие', 'ASF-005': 'соответствие',
    'REA-001': 'неприменимо', 'REA-002': 'соответствие', 'REA-003': 'неприменимо', 'REA-004': 'неприменимо', 'REA-005': 'соответствие' });
  assert.deepEqual(v.unconnected, []);
  for (const r of v.rules.filter(r => /^(ASF|REA)-/.test(r.rule_id))) assert.equal(r.own_protocol, true, r.rule_id);
});
test('варианты: позднее начало, раннее согревание, противопоказание по массе, нет записи о критериях, поздний КОС', () => {
  assert.equal(run(BASE.replace('12.08.2026 07:40 — начата', '12.08.2026 09:40 — начата')).L['ASF-002'], 'предварительное отличие');
  assert.equal(run(BASE.replace('15.08.2026 07:40 — начато согревание', '14.08.2026 07:40 — начато согревание')).L['ASF-005'], 'предварительное отличие');
  assert.equal(run(BASE.replace('Масса при рождении 3400 г', 'Масса при рождении 1700 г')).L['ASF-004'], 'предварительное отличие');
  assert.equal(run(BASE.replace(/Критерии группы А[^\n]*\n/, '')).L['ASF-003'], 'недостаточно данных');
  assert.equal(run(BASE.replace('12.08.2026 03:30 — КОС', '12.08.2026 04:00 — КОС')).L['ASF-001'], 'предварительное отличие');
  assert.equal(run(BASE.replace('20 мкг/кг в/в', '0,01 мг/кг в/в')).L['REA-002'], 'предварительное отличие');
  assert.equal(run(BASE.replace('20 мкг/кг в/в', '0,02 мг/кг в/в')).L['REA-002'], 'соответствие');
  assert.equal(run(BASE.replace('10 мл/кг струйно', '30 мл/кг струйно')).L['REA-005'], 'предварительное отличие');
});
test('реанимация не потребовалась: отсроченное пережатие (REA-001) проверяется по пилотному полю', () => {
  const t = BASE.replace(/Первичная реанимация[^\n]*\n/, 'Первичная реанимация не потребовалась. Пуповина пережата через 30 секунд.\n');
  assert.equal(run(t).L['REA-001'], 'предварительное отличие');
  assert.equal(run(t.replace('через 30 секунд', 'через 90 секунд')).L['REA-001'], 'соответствие');
});
test('REA-004: срок 30 нед — 30%; срок 33 нед — 21%', () => {
  const t = BASE.replace('срок гестации 39 недель', 'срок гестации 30 недель');
  assert.equal(run(t).L['REA-004'], 'предварительное отличие');
  assert.equal(run(t.replace('воздухом (21%)', 'воздухом (21%). Начальная концентрация O2 30%').replace('вентиляция мешком и маской воздухом (21%)', 'вентиляция мешком и маской')).L['REA-004'], 'соответствие');
  assert.equal(run(BASE.replace('срок гестации 39 недель', 'срок гестации 33 недели')).L['REA-004'], 'соответствие');
});
test('неполная отметка времени рождения — интервал не вычисляется, правило не оценено', () => {
  assert.equal(XD.derive({ birth_at: '2026-08-12', hypothermia_started_at: '2026-08-12T07:40+05:00' }).data.hypothermia_start_hours_after_birth, undefined);
  assert.equal(XD.derive({ birth_at: '2026-08-12T09:00+05:00', hypothermia_started_at: '2026-08-12T07:40+05:00' }).data.hypothermia_start_hours_after_birth, undefined);
  assert.equal(XD.derive({ hypothermia_start_hours_after_birth: 1 }).data.hypothermia_start_hours_after_birth, undefined, 'ручное значение вычисляемого поля игнорируется');
});
test('без отмеченных новых протоколов извлечение 9 синтетических историй прежнее; с ними пилотные поля не меняются', () => {
  for (const h of EXG.histories) {
    const a = X.extract(h.text, { tz: '+05:00', documentId: 'т' });
    assert.deepEqual(X.extract(h.text, { tz: '+05:00', documentId: 'т', ext: XE.forProtocols([]) || undefined }), a, h.id);
    const b = X.extract(h.text, { tz: '+05:00', documentId: 'т', ext: XE.forProtocols(IDS) });
    const strip = r => r.candidates.filter(c => !(c.field in EXT.data_dictionary)).map(c => [c.field, c.value, c.alternatives, c.time_basis]);
    assert.deepEqual(strip(b), strip(a), h.id);
  }
});
