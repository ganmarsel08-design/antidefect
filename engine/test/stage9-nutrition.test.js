// Протоколы «Энтеральное питание» (№177/2023) и «Парентеральное питание» (№185/2023), правила ENT-001, PAR-001, PAR-002.
// Синтетическая история СИН-ПИТ-01 и её варианты: извлечение (только при отмеченных протоколах), вычисляемые
// «наибольшая доза аминокислот» и «наибольшая убыль массы», результаты правил. Пилот не меняется.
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
const BASE = fs.readFileSync(path.join(__dirname, 'fixtures/stage9/sin-pit-01.txt'), 'utf8');
const EXG = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage7/stage7-extraction-gold.json'), 'utf8'));
const IDS = ['enteralnoe-pitanie', 'parenteralnoe-pitanie'];

function run(text, prots = ['Энтеральное питание', 'Парентеральное питание'], ids = IDS) {
  const ex = X.extract(text, { tz: '+05:00', documentId: 'тест', ext: XE.forProtocols(ids) });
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
  return { ex, b, v, L: Object.fromEntries(v.rules.filter(r => /^(ENT|PAR)-/.test(r.rule_id)).map(r => [r.rule_id, r.label])) };
}
const TERM = BASE.replace('срок гестации 31 неделя', 'срок гестации 39 недель').replace('Масса при рождении 1450 г', 'Масса при рождении 3500 г')
  .replace('Масса тела 1410 г', 'Масса тела 3300 г').replace('Масса тела 1380 г', 'Масса тела 3220 г').replace('масса тела 1360 г', 'масса тела 3200 г').replace('масса тела 1450 г', 'масса тела 3350 г');

test('СИН-ПИТ-01: извлечены суточные дозы аминокислот, масса тела после рождения, объём при начале обогащения', () => {
  const v = Object.fromEntries(run(BASE).ex.candidates.map(c => [c.field, c.value]));
  assert.deepEqual(v.parenteral_amino_acids_g_kg_day, [1.5, 2.5, 3.5]);
  assert.deepEqual(v.body_weights_g, [1410, 1380, 1360, 1450]);
  assert.equal(v.fortifier_start_volume_ml_kg, 120);
  assert.equal(v.birth_weight_g, 1450, 'масса при рождении — пилотное поле, в список масс после рождения не попадает');
});
test('СИН-ПИТ-01: ENT-001 и PAR-001 — соответствие, PAR-002 неприменимо (31 нед)', () => {
  const { L, v } = run(BASE);
  assert.deepEqual(L, { 'ENT-001': 'соответствие', 'PAR-001': 'соответствие', 'PAR-002': 'неприменимо' });
  assert.deepEqual(v.unconnected, []);
});
test('варианты: ранний фортификатор, аминокислоты выше 3,5, доношенный с убылью 8,6% и 12%', () => {
  assert.equal(run(BASE.replace('при объёме питания 120 мл/кг', 'при объёме питания 80 мл/кг')).L['ENT-001'], 'предварительное отличие');
  assert.equal(run(BASE.replace('аминокислоты 3,5 г/кг/сут', 'аминокислоты 4 г/кг/сут')).L['PAR-001'], 'предварительное отличие');
  assert.equal(run(TERM).L['PAR-002'], 'соответствие');
  assert.equal(run(TERM.replace('масса тела 3200 г', 'масса тела 3080 г')).L['PAR-002'], 'предварительное отличие');
});
test('вычисление: убыль массы и наибольшая доза; ручное значение вычисляемого поля игнорируется', () => {
  assert.equal(XD.derive({ birth_weight_g: 3500, body_weights_g: [3300, 3200, 3350] }).data.weight_loss_max_percent, 8.6);
  assert.equal(XD.derive({ birth_weight_g: 3500, body_weights_g: [3600] }).data.weight_loss_max_percent, 0);
  assert.equal(XD.derive({ parenteral_amino_acids_g_kg_day: [1.5, 3.8, 2] }).data.amino_acids_max_g_kg_day, 3.8);
  assert.equal(XD.derive({ parenteral_amino_acids_g_kg_day: [1.5, 'x'] }).data.amino_acids_max_g_kg_day, undefined);
  assert.equal(XD.derive({ weight_loss_max_percent: 1 }).data.weight_loss_max_percent, undefined);
});
test('отмечено только «Энтеральное питание»: дозы аминокислот и масса не извлекаются, правил PAR нет', () => {
  const { L, ex } = run(BASE, ['Энтеральное питание'], ['enteralnoe-pitanie']);
  assert.deepEqual(Object.keys(L), ['ENT-001']);
  assert.ok(!ex.candidates.some(c => c.field === 'parenteral_amino_acids_g_kg_day' || c.field === 'body_weights_g'));
});
test('без отмеченных новых протоколов извлечение 9 синтетических историй прежнее; с ними пилотные поля не меняются', () => {
  for (const h of EXG.histories) {
    const a = X.extract(h.text, { tz: '+05:00', documentId: 'т' });
    const b = X.extract(h.text, { tz: '+05:00', documentId: 'т', ext: XE.forProtocols(IDS) });
    const strip = r => r.candidates.filter(c => !(c.field in EXT.data_dictionary)).map(c => [c.field, c.value, c.alternatives, c.time_basis]);
    assert.deepEqual(strip(b), strip(a), h.id);
  }
});
