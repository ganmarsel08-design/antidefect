// Антидефект — этап 7. Генерация engine/expert-data.js: база правил, решения эксперта и 9 синтетических историй
// для страницы engine/expert.html (страница открывается как файл, без сервера и без сети).
// Содержимое — точная копия rules/pilot-rules.json и rules/expert-decisions.json (проверяется тестом).
// Запуск: node engine/test/tools/build-expert-data.js [--check]
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const rd = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const EX = rd('engine/test/fixtures/stage7/stage7-extraction-gold.json');
const data = {
  generated_from: ['rules/pilot-rules.json', 'rules/expert-decisions.json', 'rules/ext-rules.json', 'rules/protocols-catalog.json', 'engine/test/fixtures/stage7/stage7-extraction-gold.json (только тексты)'],
  rules: rd('rules/pilot-rules.json'),
  expert_decisions: rd('rules/expert-decisions.json'),
  ext_rules: rd('rules/ext-rules.json'),
  catalog: rd('rules/protocols-catalog.json'),
  // примеры этапа 9 (протоколы вне пилота): engine/test/fixtures/stage9/samples.json — id, отмечаемые протоколы, файл текста
  samples: EX.histories.map(h => ({ id: h.id, protocol: h.protocol, text: h.text })),
  samples_ext: rd('engine/test/fixtures/stage9/samples.json').map(s => ({ id: s.id, protocol: s.protocols[0], protocols: s.protocols, text: fs.readFileSync(path.join(ROOT, 'engine/test/fixtures/stage9', s.file), 'utf8') })),
};
const out = '/* Сгенерировано engine/test/tools/build-expert-data.js — не редактировать вручную. Только синтетические данные. */\n' +
  'window.ANTIDEFECT_DATA = ' + JSON.stringify(data) + ';\n';
const p = path.join(ROOT, 'engine/expert-data.js');
if (process.argv.includes('--check')) {
  if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== out) { console.error('engine/expert-data.js устарел — запустите build-expert-data.js'); process.exit(1); }
  console.log('engine/expert-data.js актуален');
} else { fs.writeFileSync(p, out); console.log('записано engine/expert-data.js', out.length, 'байт'); }
