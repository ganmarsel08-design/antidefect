'use strict';
// Каталог правил для врача и эксперта: docs/defect-rules.md из каталога и источников программы. --check — файл не устарел.
const fs = require('node:fs'), path = require('node:path');
const C = require('../../defects/catalog.js'), S = require('../../defects/sources.js');
const OUT = path.join(__dirname, '../../../docs/defect-rules.md');
const name = v => (v && typeof v === 'object' ? v.name || v.title : v);
const L = ['# Правила проверки медицинской карты', '', `Файл собран из программы (\`engine/defects/catalog.js\`, \`sources.js\`), вручную не правится. Правил: ${C.RULES.length}. Тексты актов сверены ${S.CHECKED}.`, '',
  'Правила составлены разработчиком по текстам актов и ещё не утверждены врачом-экспертом.', '', '## Акты', '', '| Акт | Номер и дата | Редакция |', '|---|---|---|'];
for (const a of Object.values(S.ACTS)) L.push(`| [${a.title}](${a.url}) | ${a.number} от ${a.date} | ${a.edition} |`);
L.push('', '## Правила');
for (const r of C.RULES) {
  L.push('', `### ${r.id}. ${r.title}`, '', `${name(C.CLASSES[r.cls])} · ${name(C.SEVERITIES[r.severity])}`, '', `- **Где применяется:** ${r.applies}`, `- **Почему это замечание:** ${r.basis}`);
  if (r.not) L.push(`- **Когда это не дефект:** ${r.not}`);
  L.push(`- **Что сделать:** ${r.fix}`);
  for (const id of r.sources) { const s = S.SOURCES[id], a = S.ACTS[s.act]; L.push(`- **Источник:** ${a.number}, ${s.clause} (ред. ${a.edition}): «${s.quote}»`); }
}
const text = L.join('\n') + '\n';
if (process.argv.includes('--check')) { if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== text) { console.error('docs/defect-rules.md устарел: node engine/test/tools/build-rules-doc.js'); process.exit(1); } console.log('docs/defect-rules.md совпадает с программой'); }
else { fs.writeFileSync(OUT, text); console.log('собран docs/defect-rules.md, правил', C.RULES.length); }
