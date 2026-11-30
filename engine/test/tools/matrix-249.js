#!/usr/bin/env node
// Версионированная поэлементная матрица 249 значений этапа 7: исходный SHA 13a21b3 и текущая программа.
// Только синтетические данные (эталон уровня 1 этапа 7). Эталон, пороги и тесты этапа 7 не меняются.
//
// Для каждого из 249 значений эталона (и для каждого элемента динамики) записываются: значение, время, дата,
// тип времени (только у текущей программы, контракт 0.8), статус, точные фрагменты с позициями — отдельно
// для исходного SHA и для текущей программы. Затем каждое значение классифицируется:
//   same            — исходный SHA и текущая программа совпадают поэлементно и оба совпадают с эталоном;
//   expected:S8-x   — расхождение ровно в записанной несовместимости (история + поле из stage7-control-expected.json);
//   unexpected      — любое другое расхождение (значение, время, фрагмент, позиция, отсутствие).
// Лишние значения (вне эталона) сравниваются отдельно: множество (поле, значение, фрагменты) у двух версий.
//
// Использование:
//   node engine/test/tools/matrix-249.js            — построить матрицу, напечатать итог; код 1 при любом unexpected
//   node engine/test/tools/matrix-249.js --write    — записать fixtures/stage8/matrix-249.json и docs/stage8/matrix-249.md
//   node engine/test/tools/matrix-249.js --check    — записанные файлы обязаны побайтово совпасть с построенными
//   --legacy-dir DIR — готовое дерево исходного SHA (иначе временный git worktree)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const LEGACY_SHA = '13a21b3b78832385e8a49be5be95c7cb9addfef6';
const TZ = '+05:00';
const GOLD_REL = 'engine/test/fixtures/stage7/stage7-extraction-gold.json';
const EXPECTED_REL = 'engine/test/fixtures/stage8/stage7-control-expected.json';
const CONTRACT_REL = 'engine/test/fixtures/stage8/matrix-249-contract.json';
const OUT_JSON = path.join(ROOT, 'engine/test/fixtures/stage8/matrix-249.json');
const OUT_MD = path.join(ROOT, 'docs/stage8/matrix-249.md');
const SCHEMA = 'stage8-matrix-249-1';

/** Репозиторий с историей git для исходного SHA: сам ROOT, либо ANTIDEFECT_GIT_ROOT (копия без .git в мутационной проверке). */
function gitRoot() {
  const cands = [ROOT, process.env.ANTIDEFECT_GIT_ROOT].filter(Boolean);
  for (const r of cands) {
    try { execFileSync('git', ['-C', r, 'cat-file', '-e', LEGACY_SHA + '^{commit}'], { stdio: 'ignore' }); return r; } catch (_) {}
  }
  throw new Error('нет истории git с исходным SHA ' + LEGACY_SHA + ' (нужен checkout с fetch-depth: 0 или ANTIDEFECT_GIT_ROOT)');
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sha256 = s => require('crypto').createHash('sha256').update(s).digest('hex');

function frs(c) { return (c && c.fragments || []).map(f => ({ text: f.text, start: f.start, end: f.end })); }

/** Снимок одного значения у одной версии программы. */
function snapshot(c, it) {
  if (!c) return { present: false };
  const s = { present: true, status: c.status, fragments: frs(c) };
  if (it.timeline) {
    const basis = c.timeline_basis || [];
    s.timeline = (c.timeline || []).map((t, i) => ({
      v: t.v, at: t.at ?? null, date: t.date ?? null,
      fragment: t.fragment ? { text: t.fragment.text, start: t.fragment.start, end: t.fragment.end } : null,
      time_basis: basis[i] ? basis[i].time_basis ?? null : null,
    }));
  } else {
    s.value = c.value === undefined ? null : c.value;
    if (c.alternatives) s.alternatives = c.alternatives;
    if (c.time_basis !== undefined) s.time_basis = c.time_basis;
  }
  return s;
}

/** Совпадает ли снимок с эталоном (та же логика, что compare() в stage7-extract.test.js). */
function matchesGold(s, it, text) {
  if (!s.present) return { ok: false, why: 'нет значения' };
  if (it.timeline) {
    const tl = s.timeline.map(t => ({ v: t.v, at: t.at, date: t.date }));
    const gt = it.timeline.map(t => ({ v: t.v, at: t.at || null, date: t.at ? t.at.slice(0, 10) : t.date }));
    if (!same(tl, gt)) return { ok: false, why: 'динамика не совпадает' };
  } else if (!same(s.value, it.value)) return { ok: false, why: 'значение не совпадает' };
  const gold = it.timeline ? it.timeline.map(t => t.q) : it.fragments;
  const hit = gold.every(g => { let i = -1, found = false; while ((i = text.indexOf(g, i + 1)) >= 0) if (s.fragments.some(f => f.start < i + g.length && i < f.end)) found = true; return found; });
  if (!hit) return { ok: false, why: 'фрагмент не совпадает с эталонным' };
  for (const f of s.fragments) if (text.slice(f.start, f.end) !== f.text) return { ok: false, why: 'фрагмент не совпадает с текстом' };
  return { ok: true };
}

/** Сравнение двух версий поэлементно, без типа времени (у исходного SHA его нет). */
function diffVersions(a, b) {
  const strip = s => {
    if (!s.present) return s;
    const o = { present: true, fragments: s.fragments };
    if (s.timeline) o.timeline = s.timeline.map(t => ({ v: t.v, at: t.at, date: t.date, fragment: t.fragment }));
    else { o.value = s.value; if (s.alternatives) o.alternatives = s.alternatives; }
    return o;
  };
  const x = strip(a), y = strip(b), out = [];
  if (x.present !== y.present) return ['присутствие'];
  if (!x.present) return [];
  if (!same(x.value, y.value)) out.push('значение');
  if (!same(x.alternatives, y.alternatives)) out.push('варианты');
  if (!same(x.timeline, y.timeline)) out.push('динамика');
  if (!same(x.fragments, y.fragments)) out.push('фрагменты');
  return out;
}

function loadExtract(dir) {
  const p = path.join(dir, 'engine/extract/extract.js');
  return require(p);
}

function extraOf(r, gold) {
  const gf = new Set(gold.items.map(i => i.field));
  return r.candidates.filter(c => !gf.has(c.field))
    .map(c => ({ field: c.field, value: c.value === undefined ? null : c.value, fragments: frs(c).map(f => f.text) }))
    .sort((a, b) => (a.field + JSON.stringify(a.value)).localeCompare(b.field + JSON.stringify(b.value)));
}

function build(legacyDir, opts = {}) {
  const goldCur = fs.readFileSync(path.join(ROOT, GOLD_REL), 'utf8');
  const goldOld = fs.readFileSync(path.join(legacyDir, GOLD_REL), 'utf8');
  if (goldCur !== goldOld) throw new Error('эталон этапа 7 отличается между исходным SHA и текущей программой — матрица не строится');
  const EX = JSON.parse(goldCur);
  const EXP = JSON.parse(fs.readFileSync(path.join(ROOT, EXPECTED_REL), 'utf8'));
  const expectedBy = new Map(EXP.incompatibilities.filter(i => i.history && i.field).map(i => [`${i.history}|${i.field}`, i]));
  const CON = opts.contract || JSON.parse(fs.readFileSync(path.join(ROOT, CONTRACT_REL), 'utf8'));
  if (CON.schema !== 'stage8-matrix-249-contract-1') throw new Error('контракт матрицы: неизвестная схема');
  const contractBy = new Map();
  for (const e of CON.entries) {
    const k = `${e.history}|${e.field}`;
    if (contractBy.has(k) || expectedBy.has(k)) throw new Error(`контракт матрицы: повтор ${k}`);
    contractBy.set(k, e);
  }
  const OLD = opts.legacyExtract || loadExtract(legacyDir), CUR = opts.currentExtract || loadExtract(ROOT);
  if (OLD === CUR) throw new Error('исходный и текущий извлекатели — один модуль');

  const rows = [], extras = [], counts = { values: 0, same: 0, expected: 0, unexpected: 0, legacy_gold: 0, current_gold: 0, timeline_elements: 0 };
  const seenExpected = new Set();
  for (const h of EX.histories) {
    const ro = OLD.extract(h.text, { tz: TZ }), rc = CUR.extract(h.text, { tz: TZ });
    const bo = new Map(ro.candidates.map(c => [c.field, c])), bc = new Map(rc.candidates.map(c => [c.field, c]));
    for (const it of h.items) {
      const so = snapshot(bo.get(it.field), it), sc = snapshot(bc.get(it.field), it);
      const go = matchesGold(so, it, h.text), gc = matchesGold(sc, it, h.text);
      const d = diffVersions(so, sc);
      const key = `${h.id}|${it.field}`;
      let cls;
      if (go.ok && gc.ok && d.length === 0) cls = 'same';
      else if (expectedBy.has(key) && go.ok && !gc.ok) { cls = `expected:${expectedBy.get(key).id}`; seenExpected.add(key); }
      else if (contractBy.has(key) && go.ok && gc.ok) {
        const e = contractBy.get(key);
        const exact = same(d, e.differs_in) && same(so.fragments.map(f => f.text), e.legacy_fragments) && same(sc.fragments.map(f => f.text), e.current_fragments);
        if (exact) { cls = `expected:${e.id}`; seenExpected.add(key); } else cls = 'unexpected';
      }
      else cls = 'unexpected';
      counts.values++;
      if (go.ok) counts.legacy_gold++;
      if (gc.ok) counts.current_gold++;
      if (it.timeline) counts.timeline_elements += it.timeline.length;
      if (cls === 'same') counts.same++; else if (cls === 'unexpected') counts.unexpected++; else counts.expected++;
      rows.push({ history: h.id, field: it.field, kind: it.timeline ? 'timeline' : 'value', class: cls,
        legacy_vs_gold: go.ok ? 'ok' : go.why, current_vs_gold: gc.ok ? 'ok' : gc.why, differs_in: d,
        legacy: so, current: sc });
    }
    const eo = extraOf(ro, h), ec = extraOf(rc, h);
    if (!same(eo, ec)) extras.push({ history: h.id, legacy: eo, current: ec });
  }
  const missingExpected = [...expectedBy.keys(), ...contractBy.keys()].filter(k => !seenExpected.has(k));
  return {
    schema: SCHEMA,
    legacy_sha: LEGACY_SHA,
    gold_sha256: sha256(goldCur),
    tz: TZ,
    counts,
    expected_not_observed: missingExpected,
    extras_differ: extras,
    rows,
  };
}

function render(m) {
  const L = [];
  L.push('# Матрица 249 значений: исходный SHA 13a21b3 ↔ текущая программа');
  L.push('');
  L.push('Создано `node engine/test/tools/matrix-249.js --write`; проверяется в тесте `stage8-matrix-249.test.js` (`--check`). Только синтетические данные (эталон уровня 1 этапа 7, sha256 `' + m.gold_sha256.slice(0, 16) + '…`). Эталон, пороги и тесты этапа 7 не менялись. Это техническая сверка, не клинический допуск.');
  L.push('');
  L.push('## Итог');
  const c = m.counts;
  L.push(`- Значений эталона: **${c.values}** (из них динамика: элементов ${c.timeline_elements}).`);
  L.push(`- Исходный SHA совпадает с эталоном: ${c.legacy_gold}/${c.values}; текущая программа: ${c.current_gold}/${c.values}.`);
  L.push(`- Поэлементно одинаковы у двух версий и равны эталону: **${c.same}**.`);
  L.push(`- Расхождения ровно по записанным несовместимостям: **${c.expected}**.`);
  L.push(`- Неожиданные расхождения: **${c.unexpected}**.`);
  L.push(`- Записанные несовместимости, не найденные в матрице: ${m.expected_not_observed.length ? m.expected_not_observed.join(', ') : 'нет'}.`);
  L.push(`- Истории, где лишние значения (вне эталона) различаются: ${m.extras_differ.length ? m.extras_differ.map(e => e.history).join(', ') : 'нет'}.`);
  L.push('');
  L.push('Сравниваются значение, варианты, динамика (значение, время, дата, фрагмент элемента) и точные фрагменты с позициями. Тип времени (`time_basis`) есть только у текущей программы (контракт 0.8) и в сравнение версий не входит; он выписан в таблицу ниже.');
  L.push('');
  L.push('## Расхождения');
  const diff = m.rows.filter(r => r.class !== 'same');
  if (!diff.length) L.push('нет');
  else {
    L.push('| История | Поле | Класс | Исходный SHA | Текущая | Отличается |');
    L.push('|---|---|---|---|---|---|');
    for (const r of diff) L.push(`| ${r.history} | \`${r.field}\` | ${r.class} | ${r.legacy_vs_gold} | ${r.current_vs_gold} | ${r.differs_in.join(', ') || '—'} |`);
  }
  if (m.extras_differ.length) {
    L.push('');
    L.push('## Лишние значения вне эталона (различия между версиями)');
    for (const e of m.extras_differ) {
      const k = x => `${x.field}=${JSON.stringify(x.value)}`;
      const so = new Set(e.legacy.map(k)), sc = new Set(e.current.map(k));
      L.push(`- ${e.history}: только в исходном — ${[...so].filter(x => !sc.has(x)).join('; ') || 'нет'}; только в текущем — ${[...sc].filter(x => !so.has(x)).join('; ') || 'нет'}`);
    }
  }
  L.push('');
  L.push('## Тип времени у текущей программы (значения со временем)');
  L.push('| История | Поле | Элемент | Время | Тип времени |');
  L.push('|---|---|---|---|---|');
  for (const r of m.rows) {
    const s = r.current;
    if (!s.present) continue;
    if (s.timeline) s.timeline.forEach((t, i) => { if (t.at) L.push(`| ${r.history} | \`${r.field}\` | ${i + 1} | ${t.at} | ${t.time_basis || '—'} |`); });
    else if (s.time_basis) L.push(`| ${r.history} | \`${r.field}\` | — | ${typeof s.value === 'string' ? s.value : JSON.stringify(s.value)} | ${s.time_basis} |`);
  }
  L.push('');
  return L.join('\n');
}

function legacyTree(argv) {
  const i = argv.indexOf('--legacy-dir');
  if (i >= 0) return { dir: path.resolve(argv[i + 1]), cleanup() {} };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ad-legacy-'));
  const g = gitRoot();
  execFileSync('git', ['-C', g, 'worktree', 'add', '--detach', dir, LEGACY_SHA], { stdio: 'ignore' });
  return { dir, cleanup() { try { execFileSync('git', ['-C', g, 'worktree', 'remove', '--force', dir], { stdio: 'ignore' }); } catch (_) {} } };
}

function main(argv) {
  const t = legacyTree(argv);
  let m;
  try { m = build(t.dir); } finally { t.cleanup(); }
  const json = JSON.stringify(m, null, 1) + '\n', md = render(m);
  if (argv.includes('--write')) { fs.writeFileSync(OUT_JSON, json); fs.writeFileSync(OUT_MD, md); }
  if (argv.includes('--check')) {
    const okJ = fs.existsSync(OUT_JSON) && fs.readFileSync(OUT_JSON, 'utf8') === json;
    const okM = fs.existsSync(OUT_MD) && fs.readFileSync(OUT_MD, 'utf8') === md;
    if (!okJ || !okM) { console.error(`матрица 249: записанные файлы не совпадают с построенными (json ${okJ ? 'ok' : 'ОТЛИЧАЕТСЯ'}, md ${okM ? 'ok' : 'ОТЛИЧАЕТСЯ'})`); return 1; }
  }
  const c = m.counts;
  console.log(`матрица 249: значений ${c.values}, одинаковы ${c.same}, ожидаемые ${c.expected}, неожиданные ${c.unexpected}; исходный=эталон ${c.legacy_gold}, текущая=эталон ${c.current_gold}; лишние различаются в ${m.extras_differ.length}; не найдено записанных ${m.expected_not_observed.length}`);
  if (c.values !== 249 || c.unexpected || m.expected_not_observed.length || m.extras_differ.length) return 1;
  return 0;
}

module.exports = { build, render, snapshot, matchesGold, diffVersions, gitRoot, LEGACY_SHA };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
