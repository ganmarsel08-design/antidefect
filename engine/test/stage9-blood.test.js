// Протоколы «Использование препаратов донорской крови у новорождённых» и «Полицитемия» (№27/2017, старая редакция):
// правила TRF-001, TRF-002, POL-001. Синтетическая история СИН-КРВ-01 и её варианты. Пилот не меняется.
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
const BASE = fs.readFileSync(path.join(__dirname, 'fixtures/stage9/sin-krv-01.txt'), 'utf8');
const EXG = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage7/stage7-extraction-gold.json'), 'utf8'));
const IDS = ['ispolzovanie-preparatov-donorskoy-krovi', 'policitemiya'];

function run(text, prots = ['Препараты крови', 'Полицитемия'], ids = IDS) {
  const ex = X.extract(text, { tz: '+05:00', documentId: 'тест', ext: XE.forProtocols(ids) });
  const s = CB.createSession({ extraction: ex, actor: 'тест' });
  for (const it of s.items) if (CB.needsChoice(it.candidate)) CB.choose(s, it.candidate.id, 0);
  for (const it of s.items) {
    if (it.status !== CB.STATUS.NEW) continue;
    if (CB.needsTimeConfirm(it)) CB.confirm(s, it.candidate.id, { timeIsEvent: true, basisReason: 'тест: время события' });
    else CB.confirm(s, it.candidate.id);
  }
  const b = CB.build(s);
  const v = V.view(env, b, prots);
  return { ex, b, v, L: Object.fromEntries(v.rules.filter(r => /^(TRF|POL)-/.test(r.rule_id)).map(r => [r.rule_id, r.label])) };
}

test('СИН-КРВ-01: извлечены гематокрит (капиллярный, венозный), доза СЗП, начало и окончание трансфузии эритроцитов', () => {
  const { ex } = run(BASE);
  const v = Object.fromEntries(ex.candidates.map(c => [c.field, c.value]));
  assert.deepEqual([v.hct_capillary_percent, v.hct_venous_percent, v.ffp_dose_ml_kg], [68, 66, 12]);
  assert.equal(v.rbc_transfusion_started_at, '2026-10-25T09:00+05:00');
  assert.equal(v.rbc_transfusion_ended_at, '2026-10-25T12:30+05:00');
  assert.equal(ex.candidates.find(c => c.field === 'rbc_transfusion_ended_at').time_basis, 'unknown', 'время записи — подтверждает врач');
});
test('СИН-КРВ-01: TRF-001, TRF-002, POL-001 — соответствие', () => {
  const { L, v } = run(BASE);
  assert.deepEqual(L, { 'TRF-001': 'соответствие', 'TRF-002': 'соответствие', 'POL-001': 'соответствие' });
  assert.deepEqual(v.unconnected, []);
});
test('варианты: трансфузия 5 ч, СЗП 20 мл/кг, нет венозного гематокрита, капиллярный 60%', () => {
  assert.equal(run(BASE.replace('25.10.2026 12:30 — трансфузия', '25.10.2026 14:00 — трансфузия')).L['TRF-001'], 'предварительное отличие');
  assert.equal(run(BASE.replace('СЗП 12 мл/кг', 'СЗП 20 мл/кг')).L['TRF-002'], 'предварительное отличие');
  assert.equal(run(BASE.replace('венозный гематокрит 66%, ', '')).L['POL-001'], 'предварительное отличие');
  assert.equal(run(BASE.replace('капиллярный гематокрит 68%', 'капиллярный гематокрит 60%')).L['POL-001'], 'неприменимо');
});
test('скорость инфузии «мл/кг/ч» не принимается за дозу СЗП; ОЗПК не принимается за трансфузию эритроцитов', () => {
  const t = BASE.replace('СЗП 12 мл/кг в/в за 30 минут', 'СЗП со скоростью 10 мл/кг/ч');
  assert.equal(run(t).ex.candidates.find(c => c.field === 'ffp_dose_ml_kg'), undefined);
  const z = BASE.replace('начата трансфузия эритроцитарной взвеси', 'начато заменное переливание крови');
  assert.equal(run(z).ex.candidates.find(c => c.field === 'rbc_transfusion_started_at'), undefined);
});
test('каталог: «Полицитемия» помечена как редакция до 2018 г., правила по ней подключены', () => {
  const p = CAT.protocols.find(x => x.id === 'policitemiya');
  assert.match(p.edition_note, /до 2018/);
  assert.equal(p.rules_count, 1);
});
test('без отмеченных новых протоколов извлечение 9 синтетических историй прежнее; с ними пилотные поля не меняются', () => {
  for (const h of EXG.histories) {
    const a = X.extract(h.text, { tz: '+05:00', documentId: 'т' });
    const b = X.extract(h.text, { tz: '+05:00', documentId: 'т', ext: XE.forProtocols(IDS) });
    const strip = r => r.candidates.filter(c => !(c.field in EXT.data_dictionary)).map(c => [c.field, c.value, c.alternatives, c.time_basis]);
    assert.deepEqual(strip(b), strip(a), h.id);
  }
});
