// 04.12.2026 владелец поручил не ждать ответов на клинические вопросы и принять текущие трактовки по умолчанию.
// Пометки неясностей остаются видимыми с припиской «врач может пересмотреть». Исключения: REA-004 (стартовый кислород —
// дословно по протоколу, неясность без приписки) и ROP-001 (вопрос врачу не задавался). Пороги правил не меняются.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../expert-view.js');
const CAT = require('../../rules/protocols-catalog.json');
const EXT = require('../../rules/ext-rules.json');
const R = id => EXT.rules.find(r => r.rule_id === id);
const ACCEPTED = ['ASF-001', 'DFP-001', 'GBN-002', 'GBN-004', 'TRF-001', 'JAU-001', 'REA-002', 'REA-003'];

test('принятые по умолчанию неясности: пометка остаётся, с припиской о пересмотре', () => {
  for (const id of ACCEPTED) {
    const amb = R(id).ambiguities;
    assert.equal(amb.length, 1, id);
    assert.equal(amb[0].interim, '04.12.2026', id);
    assert.equal(amb[0].blocking, 'no', id);
    const i = V.extInfo(CAT, R(id));
    assert.equal(i.ambiguities.length, 1, id);
    assert.match(i.ambiguities[0], /Принята текущая трактовка \(по умолчанию, 04\.12\.2026\); врач может пересмотреть\.$/, id);
    assert.match(V.extInfoText(i), /неясности \(решает врач\): .*врач может пересмотреть/, id);
  }
});
test('стартовый кислород (REA-004) и ПКВ (ROP-001): неясность без приписки', () => {
  for (const id of ['REA-004', 'ROP-001']) {
    const a = R(id).ambiguities[0];
    assert.equal(a.interim, undefined, id);
    assert.doesNotMatch(V.extInfo(CAT, R(id)).ambiguities[0], /по умолчанию/, id);
  }
  assert.match(R('REA-004').ambiguities[0].text, /<35 недель — воздух/);
});
test('лечебная гипотермия 2014 и врождённая пневмония 2014: правил нет, причина — решение по умолчанию', () => {
  const P = id => CAT.protocols.find(p => p.id === id);
  assert.match(P('gipotermiya-lechebnaya').no_rules_reason, /только по редакции 2023 г\..*врач может пересмотреть/);
  assert.match(P('vrozhdennaya-pnevmoniya').no_rules_reason, /не подключать.*врач может пересмотреть/);
  assert.equal(EXT.rules.filter(r => ['gipotermiya-lechebnaya', 'vrozhdennaya-pnevmoniya'].includes(r.protocol)).length, 0);
});
