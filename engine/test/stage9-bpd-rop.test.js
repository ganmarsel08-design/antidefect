// Протоколы «Бронхолёгочная дисплазия» (№210/2024) и «Ретинопатия недоношенных» (№166/2022): правила BPD-001, BPD-002, ROP-001.
// Синтетическая история СИН-БЛД-01 и её варианты; возраст при первом осмотре — по календарным датам. Пилот не меняется.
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
const BASE = fs.readFileSync(path.join(__dirname, 'fixtures/stage9/sin-bld-01.txt'), 'utf8');
const EXG = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage7/stage7-extraction-gold.json'), 'utf8'));
const IDS = ['bld', 'retinopatiya'];

function run(text, prots = ['БЛД', 'Ретинопатия'], ids = IDS) {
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
  return { ex, b, v, L: Object.fromEntries(v.rules.filter(r => /^(BPD|ROP)-/.test(r.rule_id)).map(r => [r.rule_id, r.label])) };
}

test('СИН-БЛД-01: извлечены доза насыщения и поддерживающая доза кофеина, даты осмотров глазного дна', () => {
  const v = Object.fromEntries(run(BASE).ex.candidates.map(c => [c.field, c.value]));
  assert.deepEqual([v.caffeine_loading_dose_mg_kg, v.caffeine_maintenance_dose_mg_kg], [20, 5]);
  assert.deepEqual(v.rop_exam_dates, ['2026-09-24', '2026-10-01']);
  assert.equal(v.birth_at, '2026-09-01T22:10+05:00');
});
test('СИН-БЛД-01: BPD-001, BPD-002, ROP-001 — соответствие (первый осмотр на 23-и полные сутки, срок 28 нед)', () => {
  const { L, v } = run(BASE);
  assert.deepEqual(L, { 'BPD-001': 'соответствие', 'BPD-002': 'соответствие', 'ROP-001': 'соответствие' });
  assert.deepEqual(v.unconnected, []);
});
test('варианты: доза насыщения 10 мг/кг, поддерживающая 20 мг/кг, поздний и ранний осмотр, срок 25 нед', () => {
  assert.equal(run(BASE.replace('кофеина цитрат 20 мг/кг', 'кофеина цитрат 10 мг/кг')).L['BPD-001'], 'предварительное отличие');
  assert.equal(run(BASE.replace('кофеина цитрат 5 мг/кг', 'кофеина цитрат 20 мг/кг')).L['BPD-002'], 'предварительное отличие');
  assert.equal(run(BASE.replace('24.09.2026 11:00 — осмотр', '30.09.2026 11:00 — осмотр')).L['ROP-001'], 'предварительное отличие');
  assert.equal(run(BASE.replace('24.09.2026 11:00 — осмотр', '20.09.2026 11:00 — осмотр')).L['ROP-001'], 'предварительное отличие');
  const t25 = BASE.replace('срок гестации 28 недель', 'срок гестации 25 недель');
  assert.equal(run(t25).L['ROP-001'], 'предварительное отличие', '25 нед + 23 сут = 28,3 нед ПКВ — рано');
  assert.equal(run(t25.replace('24.09.2026 11:00 — осмотр', '08.10.2026 11:00 — осмотр').replace('01.10.2026 11:00 — осмотр', '15.10.2026 11:00 — осмотр')).L['ROP-001'], 'соответствие', '25 нед + 37 сут = 30,3 нед');
});
test('доношенный: ROP-001 неприменимо; запись «Осмотр офтальмолога от ДД.ММ.ГГГГ» тоже распознаётся', () => {
  assert.equal(run(BASE.replace('срок гестации 28 недель', 'срок гестации 38 недель')).L['ROP-001'], 'неприменимо');
  const t = BASE.replace(/24\.09\.2026 11:00 — осмотр офтальмолога:/, 'Осмотр офтальмолога от 24.09.2026:');
  assert.deepEqual(run(t).ex.candidates.find(c => c.field === 'rop_exam_dates').value, ['2026-09-24', '2026-10-01']);
});
test('вычисление возраста при осмотре: нераспознанная дата или осмотр раньше рождения — не вычисляется', () => {
  assert.equal(XD.derive({ birth_at: '2026-09-01T22:10+05:00', rop_exam_dates: ['24.09.2026'] }).data.rop_first_exam_age_days, undefined);
  assert.equal(XD.derive({ birth_at: '2026-09-01T22:10+05:00', rop_exam_dates: ['2026-08-30'] }).data.rop_first_exam_age_days, undefined);
  assert.equal(XD.derive({ rop_first_exam_age_days: 22 }).data.rop_first_exam_age_days, undefined, 'ручное значение игнорируется');
});
test('без отмеченных новых протоколов извлечение 9 синтетических историй прежнее; с ними пилотные поля не меняются', () => {
  for (const h of EXG.histories) {
    const a = X.extract(h.text, { tz: '+05:00', documentId: 'т' });
    const b = X.extract(h.text, { tz: '+05:00', documentId: 'т', ext: XE.forProtocols(IDS) });
    const strip = r => r.candidates.filter(c => !(c.field in EXT.data_dictionary)).map(c => [c.field, c.value, c.alternatives, c.time_basis]);
    assert.deepEqual(strip(b), strip(a), h.id);
  }
});
