// Протоколы «Неонатальная желтуха» и «Гемолитическая болезнь новорождённого» (№92 от 30.04.2020), правила JAU-001–003, GBN-001–006.
// Синтетическая история СИН-ГБН-01 и её варианты: извлечение (только при отмеченных протоколах), вычисляемые интервалы
// «первое измерение билирубина после события», результаты правил. Пилотные правила и извлечение без новых протоколов не меняются.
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
const BASE = fs.readFileSync(path.join(__dirname, 'fixtures/stage9/sin-gbn-01.txt'), 'utf8');
const EXG = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage7/stage7-extraction-gold.json'), 'utf8'));
const IDS = ['neonatalnaya-zheltuha', 'gbn'];

function run(text, prots = ['Желтуха', 'ГБН'], ids = IDS) {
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
  return { ex, b, v, L: Object.fromEntries(v.rules.filter(r => /^(JAU|GBN)-/.test(r.rule_id)).map(r => [r.rule_id, r.label])) };
}

test('СИН-ГБН-01: извлечены фототерапия, измерения билирубина, иммуноглобулин, ОЗПК (начало, окончание, объём)', () => {
  const { ex } = run(BASE);
  const v = Object.fromEntries(ex.candidates.map(c => [c.field, c.value]));
  assert.equal(v.phototherapy_started_at, '2026-09-05T11:00+05:00');
  assert.equal(v.phototherapy_stopped_at, '2026-09-07T10:00+05:00');
  assert.deepEqual(v.bilirubin_measurements, [{ at: '2026-09-05T15:30+05:00', umol: 210 }, { at: '2026-09-06T08:00+05:00', umol: 160 }, { at: '2026-09-07T23:00+05:00', umol: 150 }]);
  assert.equal(v.ivig_dose_g_kg, 0.8);
  assert.equal(v.exchange_transfusion_started_at, '2026-09-05T20:00+05:00');
  assert.equal(v.exchange_transfusion_ended_at, '2026-09-05T22:30+05:00');
  assert.equal(v.exchange_volume_ml_kg, 170);
  assert.equal(v.gbn_hydrops, undefined, 'отёчная форма не упомянута — сведения нет');
  // время записи — не время события без явного подтверждения врача; список с датами требует подтверждения по элементам
  assert.equal(ex.candidates.find(c => c.field === 'phototherapy_started_at').time_basis, 'unknown');
  assert.ok(CB.riskyElems(ex.candidates.find(c => c.field === 'bilirubin_measurements')).length === 3);
});
test('СИН-ГБН-01: правила желтухи и ГБН — соответствие; GBN-006 — применимость не установлена (отёчная форма не упомянута)', () => {
  const { L, v } = run(BASE);
  assert.deepEqual(L, { 'JAU-001': 'соответствие', 'JAU-002': 'соответствие', 'JAU-003': 'соответствие',
    'GBN-001': 'соответствие', 'GBN-002': 'соответствие', 'GBN-003': 'соответствие', 'GBN-004': 'соответствие', 'GBN-005': 'соответствие', 'GBN-006': 'применимость не установлена' });
  assert.deepEqual(v.unconnected, []);
});
test('отмечена только «Желтуха»: правила ГБН не показываются, ОЗПК не извлекается', () => {
  const { L, ex } = run(BASE, ['Желтуха'], ['neonatalnaya-zheltuha']);
  assert.deepEqual(Object.keys(L).sort(), ['JAU-001', 'JAU-002', 'JAU-003']);
  assert.ok(!ex.candidates.some(c => /^exchange_/.test(c.field)));
});
test('варианты: ранний и поздний билирубин, короткая ОЗПК, объём, доза иммуноглобулина, контроль после ОЗПК', () => {
  assert.equal(run(BASE.replace('05.09.2026 15:30 — общий', '05.09.2026 13:00 — общий')).L['JAU-001'], 'предварительное отличие');
  assert.equal(run(BASE.replace('05.09.2026 15:30 — общий', '05.09.2026 18:00 — общий')).L['GBN-005'], 'предварительное отличие');
  assert.equal(run(BASE.replace('07.09.2026 23:00 — общий', '08.09.2026 08:00 — общий')).L['JAU-002'], 'предварительное отличие');
  assert.equal(run(BASE.replace('05.09.2026 22:30 — ОЗПК окончена', '05.09.2026 21:30 — ОЗПК окончена')).L['GBN-003'], 'предварительное отличие');
  assert.equal(run(BASE.replace('объём ОЗПК 170 мл/кг', 'объём ОЗПК 150 мл/кг')).L['GBN-002'], 'предварительное отличие');
  assert.equal(run(BASE.replace('срок гестации 38 недель', 'срок гестации 34 недели').replace('объём ОЗПК 170 мл/кг', 'объём ОЗПК 165 мл/кг')).L['GBN-002'], 'предварительное отличие');
  assert.equal(run(BASE.replace('0,8 г/кг в/в', '1,5 г/кг в/в')).L['GBN-001'], 'предварительное отличие');
  assert.equal(run(BASE.replace('0,8 г/кг в/в', '1,5 г/кг в/в')).L['JAU-003'], 'предварительное отличие');
  assert.equal(run(BASE.replace('06.09.2026 08:00 — общий', '06.09.2026 14:00 — общий')).L['GBN-004'], 'предварительное отличие');
});
test('отёчная форма ГБН: GBN-006 применимо, без времени пережатия — недостаточно данных; 5 с — соответствие', () => {
  const t = BASE.replace('желтушная форма', 'отёчная форма');
  const h = t.replace('Диагноз: Гемолитическая болезнь новорождённого по резус-фактору, отёчная форма.', 'Диагноз: Отёчная форма ГБН по резус-фактору.');
  assert.equal(run(h).L['GBN-006'], 'недостаточно данных');
  assert.equal(run(h + 'Пуповина пережата через 5 секунд.\n').L['GBN-006'], 'соответствие');
});
test('анти-резус иммуноглобулин матери не принимается за иммуноглобулин ребёнку', () => {
  const t = BASE.replace(/Иммуноглобулин человека[^\n]*\n/, 'Матери вводился антирезус иммуноглобулин 0,3 г/кг по данным обменной карты.\n');
  assert.equal(run(t).ex.candidates.find(c => c.field === 'ivig_dose_g_kg'), undefined);
});
test('первое измерение после события: без полной отметки времени у любого измерения — значение не вычисляется', () => {
  const pt = '2026-09-05T11:00+05:00';
  assert.equal(XD.derive({ phototherapy_started_at: pt, bilirubin_measurements: [{ at: '2026-09-05T15:30+05:00', umol: 210 }] }).data.bili_hours_after_pt_start, 4.5);
  assert.equal(XD.derive({ phototherapy_started_at: pt, bilirubin_measurements: [{ at: '2026-09-05', umol: 200 }, { at: '2026-09-05T15:30+05:00', umol: 210 }] }).data.bili_hours_after_pt_start, undefined);
  assert.equal(XD.derive({ phototherapy_started_at: pt, bilirubin_measurements: [{ at: '2026-09-05T09:00+05:00', umol: 200 }] }).data.bili_hours_after_pt_start, undefined, 'измерений после события нет');
  assert.equal(XD.derive({ bili_hours_after_pt_start: 5 }).data.bili_hours_after_pt_start, undefined, 'ручное значение вычисляемого поля игнорируется');
});
test('без отмеченных новых протоколов извлечение 9 синтетических историй прежнее; с ними пилотные поля не меняются', () => {
  for (const h of EXG.histories) {
    const a = X.extract(h.text, { tz: '+05:00', documentId: 'т' });
    const b = X.extract(h.text, { tz: '+05:00', documentId: 'т', ext: XE.forProtocols(IDS) });
    const strip = r => r.candidates.filter(c => !(c.field in EXT.data_dictionary)).map(c => [c.field, c.value, c.alternatives, c.time_basis]);
    assert.deepEqual(strip(b), strip(a), h.id);
  }
});
