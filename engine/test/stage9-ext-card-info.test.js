// Карточки и выгрузка правил вне пилота: реквизиты протокола (номер, дата), пометка о редакции, оговорки и неясности
// из определения правила. Пилотные правила этих сведений не получают — их карточки и выгрузка не меняются.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../expert-view.js');
const RP = require('../expert-report.js');
const CAT = require('../../rules/protocols-catalog.json');
const EXT = require('../../rules/ext-rules.json');
const PILOT = require('../../rules/pilot-rules.json');
const R = id => EXT.rules.find(r => r.rule_id === id);

test('правило вне пилота: номер и дата протокола, оговорки, неясности', () => {
  const i = V.extInfo(CAT, R('GBN-004'));
  assert.match(i.protocol, /ГБН — протокол №\d+ от \d\d\.\d\d\.\d{4}/);
  assert.equal(i.edition, null);
  assert.ok(i.caveats.some(c => /не реже 1 раза в 24 часа/.test(c)));
  assert.ok(i.ambiguities.some(a => /[Чч]ерез 12 часов/.test(a)));
});
test('протокол старой редакции: пометка о редакции в сведениях карточки', () => {
  const i = V.extInfo(CAT, R('POL-001'));
  assert.match(i.edition, /до 2018/);
  assert.match(V.extInfoText(i), /редакция: редакция до 2018/);
});
test('пилотные правила — без дополнительных сведений', () => {
  for (const r of PILOT.rules) assert.equal(V.extInfo(CAT, r), null, r.rule_id);
  assert.equal(V.extInfoText(null), '');
});
test('выгрузка: сведения правила вне пилота выводятся под меткой; без ruleInfo строка прежняя', () => {
  const view = { shown: [{ rule_id: 'GBN-004' }], rules: [{ rule_id: 'GBN-004', label: 'соответствие' }], ui_warnings: [], hidden: [], counts: {}, unconnected: [] };
  const built = { case: { data: {}, sources: {} }, completeness: { time_warnings: [], source_warnings: [] }, items: [] };
  const base = { view, built, journal: [], documentId: 'т', tz: '+05:00', text: '', comments: {}, justifications: {}, generatedAt: 'т' };
  let html; try { html = RP.buildReport(Object.assign({ ruleInfo: { 'GBN-004': V.extInfoText(V.extInfo(CAT, R('GBN-004'))) } }, base)); } catch (e) { return assert.fail('buildReport: ' + e.message); }
  assert.match(html, /<td>соответствие<br><small>ГБН — протокол №/);
  assert.match(html, /неясности \(решает врач\)/);
  assert.match(RP.buildReport(base), /<td>соответствие<\/td>/);
});
