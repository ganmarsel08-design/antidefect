// 04.12.2026 владелец разрешил применять программу на реальных историях (локально, без передачи данных).
// Дефект: на экране 1 извлечение запускалось только после отметки «текст синтетический», а выгрузка всегда писала
// «Данные синтетические» — на реальной истории врачу пришлось бы подтверждать ложное утверждение, а документ содержал бы его.
// Проверка: выбор источника (синтетический пример / реальная история), строка источника в выгрузке. Только синтетические тексты.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const X = require('../extract/extract.js');
const CB = require('../case-builder.js');
const V = require('../expert-view.js');
const RP = require('../expert-report.js');
const env = { RulesEngine: require('../rules-engine.js'), Derive: require('../derive.js'), db: require('../../rules/pilot-rules.json'), expertDecisions: require('../../rules/expert-decisions.json') };
const EX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage7/stage7-extraction-gold.json'), 'utf8'));
const HTML = fs.readFileSync(path.join(__dirname, '..', 'expert.html'), 'utf8');
const APP = fs.readFileSync(path.join(__dirname, '..', 'expert-app.js'), 'utf8');

function report(realData) {
  const text = EX.histories.find(h => h.id === 'СИН-РДС-01').text;
  const s = CB.createSession({ extraction: X.extract(text, { tz: '+05:00', documentId: 'тест' }), actor: 'эксперт-тест' });
  const b = CB.build(s);
  return RP.buildReport({ view: V.view(env, b, ['РДС']), built: b, journal: s.journal, documentId: 'тест', tz: '+05:00', text, realData, comments: {}, justifications: {}, generatedAt: 'т' });
}

test('экран 1: источник текста — выбор из двух (синтетический пример / реальная история), без ложного подтверждения', () => {
  assert.match(HTML, /<input type="radio" name="srckind" id="synth"/);
  assert.match(HTML, /<input type="radio" name="srckind" id="real"/);
  assert.doesNotMatch(HTML, /Подтверждаю: текст синтетический/);
  assert.match(HTML, /только на этом компьютере/);
  assert.match(APP, /!\$\('synth'\)\.checked && !\$\('real'\)\.checked \? 'Укажите источник текста/);
});
test('выгрузка: реальная история не помечается «Данные синтетические»', () => {
  const real = report(true);
  assert.doesNotMatch(real, /Данные синтетические/);
  assert.match(real, /Реальная история \(обработана локально/);
  assert.match(real, /ПРЕДВАРИТЕЛЬНО — черновик, не экспертное заключение/);
});
test('выгрузка: синтетический пример по-прежнему помечен «Данные синтетические» (контроль)', () => {
  assert.match(report(false), /Данные синтетические/);
  assert.match(report(undefined), /Данные синтетические/);
});
