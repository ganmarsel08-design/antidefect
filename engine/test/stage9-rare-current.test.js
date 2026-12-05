// Протоколы действующих редакций: «Гипераммониемия» (№220/2024), «Пороки развития диафрагмы» (№231/2025),
// «Уход за маловесными» (№177/2023): правила HAM-001, CDH-001, LBW-001. Синтетические СИН-ГАМ-01, СИН-ДГ-01. Пилот не меняется.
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
const BASE = fs.readFileSync(path.join(__dirname, 'fixtures/stage9/sin-gam-01.txt'), 'utf8');
const DG = fs.readFileSync(path.join(__dirname, 'fixtures/stage9/sin-dg-01.txt'), 'utf8');
const EXG = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage7/stage7-extraction-gold.json'), 'utf8'));
const IDS = ['giperammoniemiya', 'uhod-za-malovesnymi'];
const DGI = ['poroki-razvitiya-diafragmy'];

function run(text, prots = ['Гипераммониемия', 'Уход за маловесными'], ids = IDS) {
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
  return { ex, b, v, L: Object.fromEntries(v.rules.filter(r => /^(HAM|CDH|LBW)-/.test(r.rule_id)).map(r => [r.rule_id, r.label])) };
}

const dg = t => run(t, ['Пороки диафрагмы'], DGI);

test('СИН-ГАМ-01: извлечены аммиак (список), дезинтоксикация, сеансы кенгуру в минутах', () => {
  const v = Object.fromEntries(run(BASE).ex.candidates.map(c => [c.field, c.value]));
  assert.deepEqual(v.ammonia_umol_l, [310, 120]);
  assert.equal(v.ammonia_detox_given, true);
  assert.deepEqual(v.kmc_sessions_minutes, [90, 120]);
});
test('СИН-ГАМ-01: HAM-001 и LBW-001 — соответствие', () => {
  const { L, v } = run(BASE);
  assert.deepEqual(L, { 'HAM-001': 'соответствие', 'LBW-001': 'соответствие' });
  assert.deepEqual(v.unconnected, []);
});
test('варианты гипераммониемии и кенгуру: без дезинтоксикации, аммиак 150, «не проводился гемодиализ», сеанс 40 минут', () => {
  const noDetox = BASE.replace('начат бензоат натрия в/в, ', '');
  assert.equal(run(noDetox).L['HAM-001'], 'недостаточно данных');
  assert.equal(run(BASE.replace('Аммиак крови 310', 'Аммиак крови 150')).L['HAM-001'], 'неприменимо');
  assert.equal(run(noDetox.replace('белок отменён.', 'белок отменён, гемодиализ не проводился.')).ex.candidates.find(c => c.field === 'ammonia_detox_given'), undefined);
  assert.equal(run(BASE.replace('метод кенгуру 2 часа', 'метод кенгуру 40 минут')).L['LBW-001'], 'предварительное отличие');
});
test('СИН-ДГ-01: явное «без масочной вентиляции и CPAP» — CDH-001 соответствие; маска в родзале — отличие; нет записи — недостаточно данных', () => {
  assert.equal(dg(DG).ex.candidates.find(c => c.field === 'dr_mask_or_cpap').value, false);
  assert.equal(dg(DG).L['CDH-001'], 'соответствие');
  assert.equal(dg(DG.replace('сразу интубирован, ИВЛ через интубационную трубку, установлен желудочный зонд. Без масочной вентиляции и CPAP.', 'ИВЛ мешком и маской 2 минуты, затем интубирован.')).L['CDH-001'], 'предварительное отличие');
  assert.equal(dg(DG.replace(' Без масочной вентиляции и CPAP.', '')).L['CDH-001'], 'недостаточно данных');
  assert.equal(dg(DG.replace(' Без масочной вентиляции и CPAP.', '') + '05.11.2026 10:00 — экстубирован, переведён на CPAP.\n').L['CDH-001'], 'недостаточно данных', 'CPAP вне родильного зала не считается');
});
test('вычисление: наибольший аммиак и самый короткий сеанс; ручное значение игнорируется', () => {
  assert.equal(XD.derive({ ammonia_umol_l: [120, 310] }).data.ammonia_max_umol_l, 310);
  assert.equal(XD.derive({ kmc_sessions_minutes: [120, 45] }).data.kmc_session_min_minutes, 45);
  assert.equal(XD.derive({ kmc_session_min_minutes: 90 }).data.kmc_session_min_minutes, undefined);
});
test('без отмеченных новых протоколов извлечение 9 синтетических историй прежнее; с ними пилотные поля не меняются', () => {
  for (const h of EXG.histories) {
    const a = X.extract(h.text, { tz: '+05:00', documentId: 'т' });
    const b = X.extract(h.text, { tz: '+05:00', documentId: 'т', ext: XE.forProtocols(IDS.concat(DGI)) });
    const strip = r => r.candidates.filter(c => !(c.field in EXT.data_dictionary)).map(c => [c.field, c.value, c.alternatives, c.time_basis]);
    assert.deepEqual(strip(b), strip(a), h.id);
  }
});
