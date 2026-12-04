// Протоколы «ЦМВ-инфекция у новорождённых» и «Диабетическая фетопатия» (№27/2017, старая редакция): правила CMV-001, CMV-002,
// DFP-001. Синтетическая история СИН-ЦМВ-01 и её варианты: дозы, первое измерение глюкозы после рождения. Пилот не меняется.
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
const BASE = fs.readFileSync(path.join(__dirname, 'fixtures/stage9/sin-cmv-01.txt'), 'utf8');
const EXG = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage7/stage7-extraction-gold.json'), 'utf8'));
const IDS = ['cmv', 'diabeticheskaya-fetopatiya'];

function run(text, prots = ['ЦМВ', 'Диабетическая фетопатия'], ids = IDS) {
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
  return { ex, b, v, L: Object.fromEntries(v.rules.filter(r => /^(CMV|DFP)-/.test(r.rule_id)).map(r => [r.rule_id, r.label])) };
}

test('СИН-ЦМВ-01: извлечены дозы ганцикловира и валганцикловира, время рождения, измерения глюкозы', () => {
  const { ex } = run(BASE);
  const v = Object.fromEntries(ex.candidates.map(c => [c.field, c.value]));
  assert.deepEqual([v.ganciclovir_dose_mg_kg, v.valganciclovir_dose_mg_kg], [6, 16]);
  assert.deepEqual(v.glucose_measurements, [{ at: '2026-11-10T06:15+05:00', mmol: 2.4 }, { at: '2026-11-10T09:30+05:00', mmol: 2.9 }]);
  assert.equal(CB.riskyElems(ex.candidates.find(c => c.field === 'glucose_measurements')).length, 2, 'время записи — подтверждение по каждому измерению');
});
test('СИН-ЦМВ-01: CMV-001, CMV-002, DFP-001 — соответствие (глюкоза через 45 минут)', () => {
  const { L, v } = run(BASE);
  assert.deepEqual(L, { 'CMV-001': 'соответствие', 'CMV-002': 'соответствие', 'DFP-001': 'соответствие' });
  assert.deepEqual(v.unconnected, []);
});
test('варианты: ганцикловир 5 мг/кг, валганцикловир 15 мг/кг, глюкоза через 2 ч, через 15 минут, не измерялась', () => {
  assert.equal(run(BASE.replace('ганцикловир 6 мг/кг', 'ганцикловир 5 мг/кг')).L['CMV-001'], 'предварительное отличие');
  assert.equal(run(BASE.replace('валганцикловир 16 мг/кг', 'валганцикловир 15 мг/кг')).L['CMV-002'], 'предварительное отличие');
  assert.equal(run(BASE.replace('10.11.2026 06:15 — глюкоза', '10.11.2026 07:30 — глюкоза')).L['DFP-001'], 'предварительное отличие');
  assert.equal(run(BASE.replace('10.11.2026 06:15 — глюкоза', '10.11.2026 05:45 — глюкоза')).L['DFP-001'], 'предварительное отличие');
  assert.equal(run(BASE.replace(/10\.11\.2026 0[69]:[13][05] — глюкоза[^\n]*\n/g, '')).L['DFP-001'], 'недостаточно данных');
});
test('валганцикловир не принимается за ганцикловир', () => {
  const v = run(BASE.replace(/12\.11\.2026 14:00[^\n]*\n/, '')).ex.candidates;
  assert.equal(v.find(c => c.field === 'ganciclovir_dose_mg_kg'), undefined);
  assert.equal(v.find(c => c.field === 'valganciclovir_dose_mg_kg').value, 16);
});
test('без отмеченных новых протоколов извлечение 9 синтетических историй прежнее; с ними пилотные поля не меняются', () => {
  for (const h of EXG.histories) {
    const a = X.extract(h.text, { tz: '+05:00', documentId: 'т' });
    const b = X.extract(h.text, { tz: '+05:00', documentId: 'т', ext: XE.forProtocols(IDS) });
    const strip = r => r.candidates.filter(c => !(c.field in EXT.data_dictionary)).map(c => [c.field, c.value, c.alternatives, c.time_basis]);
    assert.deepEqual(strip(b), strip(a), h.id);
  }
});
