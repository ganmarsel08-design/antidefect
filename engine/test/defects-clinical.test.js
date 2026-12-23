'use strict';
// Случаи независимого клинического ревью: 270+ оформлений и ситуаций без дефекта и пропуски, найденные рецензентом. Все карты вымышлены.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const E = require('../defects/index.js'), FIX = path.join(__dirname, 'fixtures/defects'), read = f => fs.readFileSync(path.join(FIX, f), 'utf8');
const cases = JSON.parse(read('review.json')), rules = t => { const r = E.run(t); assert.deepEqual(r.errors, []); return r.findings.map(f => f.rule); };
const build = c => (c.edits || []).reduce((t, [a, b]) => { if (a === '$END') return t.trimEnd() + '\n' + b; assert.ok(t.includes(a), c.id + ': фрагмент не найден'); return t.replace(a, () => b); }, c.base ? read(`clean/${c.base}.txt`) : c.text);

test('клиническое ревью: допустимые записи не вызывают замечаний', () => { const bad = cases.filter(c => !c.expect && !c.open).map(c => [c.id + ' ' + c.note, rules(build(c))]).filter(x => x[1].length); assert.deepEqual(bad, []); });
test('клиническое ревью: найденные рецензентом дефекты обнаруживаются', () => { for (const c of cases.filter(x => x.expect)) { const got = new Set(rules(build(c))); for (const r of c.expect) assert.ok(got.has(r), `${c.id} ${c.note}: нет ${r}`); } });
test('официальные названия рубрик МКБ-10 не расходятся со своим кодом', () => { const bad = JSON.parse(read('icd-titles.json')).filter(([code, title]) => E.run(`Дата поступления: 01.03.2026\nВыписной эпикриз\nДиагноз заключительный: ${title} ${code}\n`).findings.some(f => ['DX-02', 'DX-03'].includes(f.rule))); assert.deepEqual(bad, []); });
test('рабочие дни: День Конституции переносится с 2027 года, Курбан-айт — выходной', () => {
  const adm = (d, dis) => E.run(`Медицинская карта стационарного пациента № 1\nДата поступления: ${d} 10:00\nДата выписки: ${dis}\n${d} 10:20 Осмотр врача. Состояние средней тяжести. ЧСС 80, АД 120/80. Врач Пример П.П.\n`).findings.some(f => f.rule === 'REC-06' && /в день поступления/.test(f.message));
  assert.equal(adm('15.03.2027', '16.03.2027'), false); assert.equal(adm('27.05.2026', '28.05.2026'), false);
  assert.equal(adm('31.08.2026', '01.09.2026'), true); // понедельник после 30.08.2026: переноса уже нет
  assert.equal(adm('01.09.2025', '02.09.2025'), false); assert.equal(adm('02.09.2025', '03.09.2025'), true); // 30.08.2025 — суббота, выходной перенесён на 01.09
  assert.equal(adm('30.08.2024', '31.08.2024'), false);
});
