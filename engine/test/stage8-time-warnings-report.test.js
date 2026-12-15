// Этап 8: события без определённого времени — отдельный признак, не «документ прочитан не полностью».
// Только синтетические данные.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const CB = require('../case-builder.js');
const V = require('../expert-view.js');
const RP = require('../expert-report.js');
const env = { RulesEngine: require('../rules-engine.js'), Derive: require('../derive.js'), db: require('../../rules/pilot-rules.json'), expertDecisions: require('../../rules/expert-decisions.json') };

const TEXT = '04.03.2026 10:00 — антибиотики отменены вчера.';
const html = (b, s, extra) => RP.buildReport(Object.assign({ view: V.view(env, b, ['Сепсис']), built: b, journal: s.journal, documentId: 'тест', tz: '+05:00', text: TEXT, comments: {}, justifications: {}, generatedAt: 'т' }, extra || {}));

test('извлечение: предупреждение о времени события есть в warnings и отдельно в time_warnings', () => {
  const r = X.extract(TEXT, { tz: '+05:00' });
  assert.equal(r.time_warnings.length, 1);
  assert.ok(r.warnings.includes(r.time_warnings[0]));
  assert.deepEqual(X.extract('04.03.2026 10:00 — антибиотики отменены.', { tz: '+05:00' }).time_warnings, []);
});

test('сессия: событие без времени — не «документ прочитан не полностью», но и не «полная проверка»', () => {
  const s = CB.createSession({ extraction: X.extract(TEXT, { tz: '+05:00' }) });
  assert.deepEqual(s.warnings, []);
  const b = CB.build(s);
  assert.equal(b.completeness.source_complete, true);
  assert.equal(b.completeness.time_warnings.length, 1);
  assert.equal(RP.auditState(b).full, false);
  const h = html(b, s);
  assert.match(h, /СОБЫТИЯ БЕЗ АВТОМАТИЧЕСКИ ОПРЕДЕЛЁННОГО ВРЕМЕНИ/);
  assert.match(h, /антибиотики отменены вчера/);
  assert.doesNotMatch(h, /ИСХОДНЫЙ ДОКУМЕНТ ПРОЧИТАН НЕ ПОЛНОСТЬЮ/);
});

test('неполное прочтение документа по-прежнему отдельно: оба предупреждения независимы', () => {
  const s = CB.createSession({ extraction: X.extract(TEXT, { tz: '+05:00', warnings: ['не прочитано: надпись — 1 шт.'] }) });
  assert.deepEqual(s.warnings, ['не прочитано: надпись — 1 шт.']);
  const b = CB.build(s);
  assert.equal(b.completeness.source_complete, false);
  const h = html(b, s, { sourceWarnings: b.completeness.source_warnings });
  assert.match(h, /ИСХОДНЫЙ ДОКУМЕНТ ПРОЧИТАН НЕ ПОЛНОСТЬЮ: не прочитано: надпись/);
  assert.doesNotMatch(h, /ПРОЧИТАН НЕ ПОЛНОСТЬЮ:[^.]*отменены вчера/);
  assert.match(h, /СОБЫТИЯ БЕЗ АВТОМАТИЧЕСКИ ОПРЕДЕЛЁННОГО ВРЕМЕНИ/);
});
