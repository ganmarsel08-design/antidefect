// Протоколы без правил: у каждого записана причина (нет текста новой редакции, требования вне истории стационара,
// старая редакция пересекается с действующей и т. п.); причина видна на экране 1, на экране карточек и в выгрузке.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../expert-view.js');
const RP = require('../expert-report.js');
const CAT = require('../../rules/protocols-catalog.json');

test('у каждого протокола без правил есть причина; у протоколов с правилами причины нет', () => {
  for (const p of CAT.protocols) {
    if (p.rules_count) assert.equal(p.no_rules_reason, null, p.id);
    else assert.ok(typeof p.no_rules_reason === 'string' && p.no_rules_reason.length > 20, p.id);
  }
});
test('новая редакция без текста (ГИЭ, ГрБН): причина называет номер новой редакции', () => {
  for (const id of ['gie', 'gemorragicheskaya-bolezn']) {
    const p = CAT.protocols.find(x => x.id === id);
    const no = /№(\d+)/.exec(p.edition_note)[1];
    assert.match(p.no_rules_reason, new RegExp('№' + no), id);
  }
});
test('экран карточек и выгрузка: причина рядом с пометкой «не подключены»', () => {
  const u = V.unconnected(CAT, ['Тератома', 'Сепсис']);
  assert.equal(u.length, 1);
  assert.match(u[0].no_rules_reason, /требований, проверяемых по истории, нет/);
  const view = { shown: [], rules: [], ui_warnings: [], hidden: [], counts: {}, unconnected: u };
  const built = { case: { data: {}, sources: {} }, completeness: { time_warnings: [], source_warnings: [] }, items: [] };
  const html = RP.buildReport({ view, built, journal: [], documentId: 'т', tz: '+05:00', text: '', comments: {}, justifications: {}, generatedAt: 'т' });
  assert.match(html, /ещё не подключены — по ним проверка не выполнялась\.<br>«Крестцово-копчиковая тератома»: обследование/);
});
