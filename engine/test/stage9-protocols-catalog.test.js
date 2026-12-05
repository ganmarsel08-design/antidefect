// 04.12.2026: владелец потребовал выбор всех протоколов РК (на экране 1 было три флажка — РДС, НЭК, сепсис).
// Проверка: перечень из 29 протоколов реестра, пилотные значения флажков сохранены, база правил вне пилота
// собирается воспроизводимо и не пересекается с пилотной, по отмеченным протоколам без правил — явная пометка
// «правила не подключены» в результате и в выгрузке. Только синтетические данные.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const CAT = require('../../rules/protocols-catalog.json');
const EXT = require('../../rules/ext-rules.json');
const PILOT = require('../../rules/pilot-rules.json');
const REG = require('../../registry/protocols-registry.json');
const BX = require('../../rules/build/build-ext.js');
const X = require('../extract/extract.js');
const CB = require('../case-builder.js');
const V = require('../expert-view.js');
const RP = require('../expert-report.js');
const EXG = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage7/stage7-extraction-gold.json'), 'utf8'));
const env = { RulesEngine: require('../rules-engine.js'), Derive: require('../derive.js'), db: PILOT, expertDecisions: require('../../rules/expert-decisions.json'), extDb: EXT, catalog: CAT };

test('перечень: 29 протоколов базы, все есть в реестре, номер и дата из реестра', () => {
  assert.equal(CAT.protocols.length, 29);
  const reg = Object.fromEntries(REG.protocols.map(p => [p.id, p]));
  for (const p of CAT.protocols) {
    assert.ok(reg[p.id], p.id);
    assert.equal(p.approval.no, reg[p.id].approval.no, p.id);
    assert.equal(p.approval.date, reg[p.id].approval.date_iso, p.id);
    assert.ok(CAT.groups.some(g => g.id === p.group), p.id);
  }
  assert.equal(new Set(CAT.protocols.map(p => p.value)).size, 29, 'значения флажков уникальны');
});
test('пилотные протоколы: прежние значения флажков и префиксы, число правил из пилотной базы', () => {
  const m = Object.fromEntries(CAT.protocols.map(p => [p.value, p]));
  assert.deepEqual(['РДС', 'НЭК', 'Сепсис'].map(v => [m[v].prefix, m[v].rules_db, m[v].rules_count]), [['RDS', 'pilot', 10], ['NEC', 'pilot', 10], ['SEP', 'pilot', 10]]);
});
test('редакции: ГИЭ и геморрагическая болезнь помечены — в реестре есть новая редакция без текста', () => {
  const m = Object.fromEntries(CAT.protocols.map(p => [p.id, p]));
  assert.match(m.gie.edition_note, /№257 от 2026-07-01/);
  assert.match(m['gemorragicheskaya-bolezn'].edition_note, /№262 от 2026-10-02/);
  assert.match(m['nek-pediatriya'].edition_note, /по №185\/2023/);
});
test('база вне пилота: воспроизводимая сборка, не пересекается с пилотной, правила — кандидаты без подтверждения', () => {
  execFileSync('node', [path.join(ROOT, 'rules/build/build-ext.js'), '--check'], { cwd: ROOT });
  const pilotIds = new Set(PILOT.rules.map(r => r.rule_id));
  for (const r of EXT.rules) {
    assert.ok(!pilotIds.has(r.rule_id), r.rule_id);
    assert.equal(r.expert_confirmation, null); assert.equal(r.status, 'кандидат, ожидает экспертного подтверждения');
    assert.ok(r.source.quotes.length, r.rule_id);
    for (const q of r.source.quotes) assert.equal(q.sha256, BX.sha(q.text), r.rule_id);
  }
  for (const k of Object.keys(EXT.data_dictionary)) assert.ok(!PILOT.data_dictionary[k], 'поле пилота переопределено: ' + k);
  assert.equal(EXT.authenticated, false);
});

function viewOf(id, protocols) {
  const s = CB.createSession({ extraction: X.extract(EXG.histories.find(h => h.id === id).text, { tz: '+05:00', documentId: 'тест' }), actor: 'тест' });
  for (const it of s.items) if (CB.needsChoice(it.candidate)) CB.choose(s, it.candidate.id, 0);
  const b = CB.build(s);
  return { v: V.view(env, b, protocols), b, s, text: EXG.histories.find(h => h.id === id).text };
}
test('отмечен протокол без правил: пометка «не подключены», результаты пилотных правил не меняются', () => {
  const base = V.view(Object.assign({}, env, { extDb: null, catalog: null }), viewOf('СИН-СЕП-01', ['Сепсис']).b, ['Сепсис']);
  const pick = CAT.protocols.find(p => !p.rules_count);
  const { v, b, s, text } = viewOf('СИН-СЕП-01', ['Сепсис', pick.value]);
  assert.deepEqual(v.unconnected.map(x => x.value), [pick.value]);
  assert.deepEqual(v.rules.filter(r => /^(RDS|NEC|SEP)-/.test(r.rule_id)).map(r => [r.rule_id, r.label]), base.rules.map(r => [r.rule_id, r.label]));
  const html = RP.buildReport({ view: v, built: b, journal: s.journal, documentId: 'тест', tz: '+05:00', text, generatedAt: 'т', comments: {}, justifications: {} });
  assert.match(html, new RegExp('Правила по протоколам «' + pick.label.replace(/[()]/g, '.') + '» ещё не подключены'));
});
test('без перечня (старый вызов) — прежнее поведение: три пилотных протокола', () => {
  const { b } = viewOf('СИН-РДС-01', ['РДС']);
  const v = V.view({ RulesEngine: env.RulesEngine, Derive: env.Derive, db: PILOT, expertDecisions: env.expertDecisions }, b, ['РДС']);
  assert.deepEqual(v.unconnected, []);
  assert.ok(v.rules.find(r => r.rule_id === 'RDS-001').own_protocol);
});
test('отмечены только пилотные протоколы: показанные и скрытые правила те же, что без базы вне пилота (эталон этапа 8)', () => {
  const XD = require('../ext-derive.js');
  for (const h of EXG.histories) {
    const s = CB.createSession({ extraction: X.extract(h.text, { tz: '+05:00', documentId: 'т' }), actor: 'тест' });
    const b = CB.build(s), prots = [h.protocol];
    const a = V.view(Object.assign({}, env, { ExtDerive: XD }), b, prots), o = V.view(Object.assign({}, env, { extDb: null, catalog: null }), b, prots);
    assert.deepEqual([a.shown.map(r => r.rule_id), a.hidden.map(r => r.rule_id)], [o.shown.map(r => r.rule_id), o.hidden.map(r => r.rule_id)], h.id);
  }
});
