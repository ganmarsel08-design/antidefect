// Сквозная проверка (02.12, перед релиз-кандидатом): каждая синтетическая история эталона этапа 7 проходит путь
// история → извлечение → решения врача (техническая симуляция) → сборка → движок → экран → выгрузка без ошибок,
// выгрузка полная по решению врача и не содержит технического мусора. Это проверка целостности пути,
// а не доказательство клинической правильности значений (их проверяют эталоны и врач при приёмке).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const CB = require('../case-builder.js');
const V = require('../expert-view.js');
const RP = require('../expert-report.js');
const D = require('../derive.js');
const SIM = require('./tools/time-confirm-sim.js');
const GOLD = require('./fixtures/stage7/stage7-extraction-gold.json');
const env = { RulesEngine: require('../rules-engine.js'), Derive: D, db: require('../../rules/pilot-rules.json'), expertDecisions: require('../../rules/expert-decisions.json') };

function decideAll(s) {
  for (const it of s.items) {
    const id = it.candidate.id;
    if (CB.needsChoice(it.candidate)) CB.choose(s, id, 0, { timeIsEvent: true, basisReason: 'сквозная проверка: выбран первый вариант' });
    if (it.status === CB.STATUS.OK) continue;
    CB.confirm(s, id, SIM.confirmOpts(it, 'сквозная проверка'));
  }
}

for (const h of GOLD.histories) {
  test(`сквозной путь: ${h.id}`, () => {
    const ex = X.extract(h.text, { tz: '+05:00', documentId: h.id });
    assert.ok(ex.candidates.length > 0, 'есть сведения');
    const s = CB.createSession({ extraction: ex });
    decideAll(s);
    const b = CB.build(s);
    assert.equal(b.completeness.complete, true, 'решение есть по всем сведениям');
    assert.equal(b.completeness.pending, 0);
    const view = V.view(env, b, ['РДС', 'НЭК', 'Сепсис']);
    assert.ok(Array.isArray(view.shown) && view.shown.length > 0, 'есть карточки правил');
    const html = RP.buildReport({ view, built: b, journal: s.journal, documentId: h.id, tz: '+05:00', text: h.text, sourceWarnings: b.completeness.source_warnings,
      comments: {}, justifications: {}, generatedAt: 'т', derive: D });
    assert.ok(html.length > 500);
    assert.doesNotMatch(html, /undefined|NaN|\[object Object\]/, 'нет технического мусора');
    for (const r of view.shown) assert.ok(html.includes(r.rule_id), 'в выгрузке есть ' + r.rule_id);
    const e = RP.exportState(b, CB.fingerprint(b), true, CB.fingerprint);
    assert.equal(e.allowed, true, 'выгрузка разрешена: ' + e.reasons.join('; '));
  });
}
