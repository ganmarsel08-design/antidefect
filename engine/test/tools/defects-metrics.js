#!/usr/bin/env node
/*
 * Метрики проверки дефектов на синтетических картах с известным ответом.
 *   node engine/test/tools/defects-metrics.js <папка> [--verbose] [--json]
 * Папка: либо пары NN.txt + NN.json {expected:[{rule,quotes}], acceptable:[…], clean}, либо clean/*.txt + mutations.json.
 * Считает: полноту (найден ли заложенный дефект), лишние замечания, чистые карты без замечаний, точность цитат, неизменность текста.
 * Для сравнения «до/после» те же карты проверяет прежний набор правил из antidefect-3.html.
 */
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../../defects/index.js');
const ROOT = path.join(__dirname, '..', '..', '..');

function legacy() {
  const html = fs.readFileSync(path.join(ROOT, 'antidefect-3.html'), 'utf8');
  const a = html.indexOf('const NEG_RE'), b = html.indexOf('/* ================= Отрисовка');
  if (a < 0 || b < 0) return null;
  const S = { profile: 'neo' };
  const analyze = new Function('S', html.slice(a, b) + '\nreturn analyzeText;')(S);
  const MAP = { r1: ['REC-03'], r2: ['REC-09', 'REC-15'], r3: ['REC-07', 'TRN-01'], r4: ['NEO-01'], r5: ['SUR-02', 'OBS-01'] };
  return (text, profile) => { S.profile = /neo|новор/i.test(profile || '') ? 'neo' : /obst|акуш/i.test(profile || '') ? 'ob' : 'gen'; return analyze(text).map(f => ({ rules: MAP[f.id], id: f.id, message: f.msg })); };
}

function load(dir) {
  const cases = [];
  if (fs.existsSync(path.join(dir, 'mutations.json'))) {
    const clean = Object.fromEntries(fs.readdirSync(path.join(dir, 'clean')).filter(f => f.endsWith('.txt')).map(f => [f.slice(0, -4), fs.readFileSync(path.join(dir, 'clean', f), 'utf8')]));
    for (const [id, text] of Object.entries(clean)) cases.push({ id, text, clean: true, expected: [], acceptable: [], profile: id });
    for (const m of JSON.parse(fs.readFileSync(path.join(dir, 'mutations.json'), 'utf8'))) {
      let text = clean[m.base];
      for (const e of m.edits) { if (text.split(e.find).length !== 2) throw new Error(`${m.id}: правка неоднозначна: ${e.find.slice(0, 60)}`); text = text.replace(e.find, () => e.replace); }
      cases.push({ id: m.id, text, clean: !m.expect.length, expected: m.expect.map(rule => ({ rule })), acceptable: m.allow || [], profile: m.base });
    }
  } else for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), t = path.join(dir, f.replace(/\.json$/, '.txt'));
    if (!fs.existsSync(t)) continue;
    cases.push({ id: f.slice(0, -5), text: fs.readFileSync(t, 'utf8'), clean: !!j.clean, expected: j.expected || [], acceptable: (j.acceptable || []).map(x => (typeof x === 'string' ? x : x.rule)), profile: j.profile, meta: j });
  }
  return cases;
}

function measure(cases) {
  const old = legacy(), r = { cards: cases.length, clean: 0, cleanSilent: 0, cleanFindings: 0, expected: 0, found: 0, foundQuote: 0, findings: 0, right: 0, acceptable: 0, extra: 0, quotes: 0, quotesExact: 0, textIntact: 0, errors: 0, old: { found: 0, extra: 0, cleanSilent: 0, findings: 0 }, misses: [], extras: [] };
  for (const c of cases) {
    const before = c.text, res = E.run(c.text); r.textIntact += +(res.version && before === c.text); r.errors += res.errors.length;
    const want = new Set(c.expected.map(x => x.rule)), ok = new Set(c.acceptable);
    for (const f of res.findings) { r.findings++; if (want.has(f.rule)) r.right++; else if (ok.has(f.rule)) r.acceptable++; else { r.extra++; r.extras.push({ card: c.id, rule: f.rule, message: f.message, quote: (f.evidence[0] || {}).quote }); }
      for (const e of f.evidence) { r.quotes++; r.quotesExact += +(e.quote.length > 0 && c.text.slice(e.start, e.end) === e.quote); } }
    for (const x of c.expected) { r.expected++; const hit = res.findings.filter(f => f.rule === x.rule);
      if (hit.length) { r.found++; const q = [].concat(x.quotes || x.quote || []); if (!q.length || hit.some(f => f.evidence.some(e => q.some(s => { const i = c.text.indexOf(s); return i >= 0 && e.start < i + s.length && e.end > i; })))) r.foundQuote++; }
      else r.misses.push({ card: c.id, rule: x.rule, why: x.why || '', quote: [].concat(x.quotes || [])[0] || '' }); }
    if (c.clean) { r.clean++; const bad = res.findings.filter(f => !ok.has(f.rule)); r.cleanFindings += bad.length; r.cleanSilent += +!bad.length; }
    if (old) { const l = old(c.text, c.profile), hits = c.expected.filter(x => l.some(o => o.rules.includes(x.rule))).length; r.old.findings += l.length; r.old.found += hits; r.old.extra += l.filter(o => !o.rules.some(q => want.has(q) || ok.has(q))).length; if (c.clean) r.old.cleanSilent += +!l.length; }
  }
  return r;
}

function report(r) {
  const p = (a, b) => (b ? `${a} из ${b} (${(100 * a / b).toFixed(1).replace('.', ',')} %)` : 'нет данных');
  return [
    `Карт: ${r.cards}, из них без дефектов: ${r.clean}`,
    `Заложенных дефектов найдено: ${p(r.found, r.expected)}; прежние правила 3.1: ${p(r.old.found, r.expected)}`,
    `Из найденных цитата указывает на заложенное место: ${p(r.foundQuote, r.found)}`,
    `Замечаний всего: ${r.findings}; верных ${r.right}, допустимых ${r.acceptable}, лишних ${r.extra} → точность ${p(r.right + r.acceptable, r.findings)}; у 3.1 лишних ${r.old.extra} из ${r.old.findings}`,
    `Чистые карты без единого лишнего замечания: ${p(r.cleanSilent, r.clean)}; у 3.1: ${p(r.old.cleanSilent, r.clean)}`,
    `Цитат совпало с текстом дословно: ${p(r.quotesExact, r.quotes)}; текст карты не изменён: ${p(r.textIntact, r.cards)}; ошибок правил: ${r.errors}`,
  ].join('\n');
}

module.exports = { load, measure, report };
if (require.main === module) {
  const dir = process.argv[2]; if (!dir) { console.error('Укажите папку с картами'); process.exit(2); }
  const r = measure(load(path.resolve(dir)));
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 1)); else console.log(report(r));
  if (process.argv.includes('--verbose')) { console.log('\nПРОПУСКИ'); r.misses.forEach(m => console.log(` ${m.card} ${m.rule} | ${m.why} | ${m.quote.slice(0, 160)}`)); console.log('\nЛИШНИЕ'); r.extras.forEach(m => console.log(` ${m.card} ${m.rule} | ${m.message.slice(0, 200)} | ${(m.quote || '').slice(0, 140)}`)); }
}
