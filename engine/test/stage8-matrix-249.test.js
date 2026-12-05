// Этап 8: версионированная поэлементная матрица 249 значений (исходный SHA 13a21b3 ↔ текущая программа).
// Только синтетические данные. Эталон, пороги и тесты этапа 7 не меняются.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const M = require('./tools/matrix-249.js');

const ROOT = path.resolve(__dirname, '..', '..');
const CONTRACT = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage8/matrix-249-contract.json'), 'utf8'));
const RECORDED = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage8/matrix-249.json'), 'utf8'));
const CUR = require('../extract/extract.js');

let dir, G;
test.before(() => {
  G = M.gitRoot(); // без истории git — отказ (не пропуск)
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ad-m249-'));
  execFileSync('git', ['-C', G, 'worktree', 'add', '--detach', dir, M.LEGACY_SHA], { stdio: 'ignore' });
});
test.after(() => { try { execFileSync('git', ['-C', G, 'worktree', 'remove', '--force', dir], { stdio: 'ignore' }); } catch (_) {} });

const legacy = () => require(path.join(dir, 'engine/extract/extract.js'));
const clone = o => JSON.parse(JSON.stringify(o));
/** Извлекатель, у которого после извлечения правится один кандидат. */
const mutant = (field, fn) => ({ extract(t, o) { const r = CUR.extract(t, o); for (const c of r.candidates) if (c.field === field) fn(c); return r; } });

test('матрица: 249 значений, 242 одинаковы, 7 ровно записанных отличий, ноль неожиданных; записанные файлы совпадают', () => {
  const m = M.build(dir);
  assert.equal(m.counts.values, 249);
  assert.equal(m.counts.legacy_gold, 249);
  assert.equal(m.counts.current_gold, 246);
  assert.equal(m.counts.same, 242);
  assert.equal(m.counts.expected, 7);
  assert.equal(m.counts.unexpected, 0);
  assert.deepEqual(m.expected_not_observed, []);
  assert.deepEqual(m.extras_differ, []);
  const ids = m.rows.filter(r => r.class !== 'same').map(r => `${r.class}|${r.history}|${r.field}`).sort();
  assert.deepEqual(ids, [
    'expected:S8-1|СИН-СЕП-01|sample_site',
    'expected:S8-2|СИН-СЕП-03|immunoglobulin_given',
    'expected:S8-5|СИН-НЭК-03|antibiotics_started',
    'expected:S8-6|СИН-СЕП-01|benzylpenicillin_prescribed_at',
    'expected:S8-6|СИН-СЕП-01|gentamicin_prescribed_at',
    'expected:S8-6|СИН-СЕП-03|benzylpenicillin_prescribed_at',
    'expected:S8-6|СИН-СЕП-03|gentamicin_prescribed_at',
  ].sort());
  assert.equal(JSON.stringify(m, null, 1) + '\n', fs.readFileSync(path.join(__dirname, 'fixtures/stage8/matrix-249.json'), 'utf8'));
  assert.equal(M.render(m), fs.readFileSync(path.join(ROOT, 'docs/stage8/matrix-249.md'), 'utf8'));
});

test('каждая строка матрицы: у текущей программы время со своим типом; у динамики — тип на каждый элемент', () => {
  for (const r of RECORDED.rows) {
    if (!r.current.present || !r.current.timeline) continue;
    for (const t of r.current.timeline) if (t.at) assert.ok(['event_time', 'document_time', 'unknown'].includes(t.time_basis), `${r.history} ${r.field}: ${t.time_basis}`);
  }
});

test('негатив: изменённое значение текущей программы — неожиданное расхождение', () => {
  const m = M.build(dir, { currentExtract: mutant('weight_kg', c => { c.value = (c.value || 0) + 0.01; }) });
  assert.ok(m.counts.unexpected >= 1);
});

test('негатив: сдвинутое время элемента динамики — неожиданное', () => {
  const m = M.build(dir, { currentExtract: mutant('gi_passage_restored', c => { for (const t of c.timeline || []) if (t.at) t.at = t.at.replace(/T\d\d/, 'T23'); }) });
  assert.ok(m.rows.some(r => r.field === 'gi_passage_restored' && r.class === 'unexpected'));
});

test('негатив: сдвиг позиции фрагмента при том же тексте — неожиданное', () => {
  const m = M.build(dir, { currentExtract: mutant('gestational_age_weeks', c => { c.fragments = c.fragments.map(f => ({ ...f, start: f.start + 0, end: f.end + 1, text: f.text })); }) });
  assert.ok(m.rows.some(r => r.field === 'gestational_age_weeks' && r.class === 'unexpected'));
});

test('негатив: S8-6 с иным текстом цитаты — неожиданное, а не ожидаемое', () => {
  const con = clone(CONTRACT); con.entries[0].current_fragments = ['03.07.2026 08:30'];
  const m = M.build(dir, { contract: con });
  assert.equal(m.rows.find(r => r.history === 'СИН-СЕП-01' && r.field === 'benzylpenicillin_prescribed_at').class, 'unexpected');
});

test('негатив: запись контракта, которой нет в матрице, — «не найдено записанных»', () => {
  const con = clone(CONTRACT); con.entries.push({ ...con.entries[0], history: 'СИН-РДС-01', field: 'weight_kg' });
  const m = M.build(dir, { contract: con });
  assert.ok(m.counts.unexpected === 0 ? m.expected_not_observed.includes('СИН-РДС-01|weight_kg') : true);
  assert.ok(m.expected_not_observed.includes('СИН-РДС-01|weight_kg'));
});

test('негатив: повтор записи контракта или пересечение с несовместимостями этапа 7 — отказ', () => {
  const con = clone(CONTRACT); con.entries.push(con.entries[0]);
  assert.throws(() => M.build(dir, { contract: con }), /повтор/);
  const con2 = clone(CONTRACT); con2.entries.push({ ...con2.entries[0], history: 'СИН-СЕП-01', field: 'sample_site' });
  assert.throws(() => M.build(dir, { contract: con2 }), /повтор/);
});

test('негатив: «исходный» извлекатель подменён текущим — записанные S8-1/2/5 не наблюдаются как ожидаемые', () => {
  const m = M.build(dir, { legacyExtract: { extract: (t, o) => CUR.extract(t, o) } });
  assert.ok(m.counts.unexpected > 0 || m.expected_not_observed.length > 0);
  assert.ok(m.rows.find(r => r.field === 'sample_site' && r.history === 'СИН-СЕП-01').class !== 'expected:S8-1');
});

test('негатив: лишнее значение вне эталона только у текущей программы — различие лишних', () => {
  const extra = { extract(t, o) { const r = CUR.extract(t, o); r.candidates.push({ field: 'zz_extra', value: 1, fragments: [] }); return r; } };
  const m = M.build(dir, { currentExtract: extra });
  assert.equal(m.extras_differ.length, 9);
});

test('негатив: --check ловит правку записанной матрицы (CLI, код 1)', () => {
  const p = path.join(__dirname, 'fixtures/stage8/matrix-249.json');
  const orig = fs.readFileSync(p, 'utf8');
  try {
    fs.writeFileSync(p, orig.replace('"same": 242', '"same": 243'));
    let code = 0;
    try { execFileSync(process.execPath, [path.join(__dirname, 'tools/matrix-249.js'), '--check', '--legacy-dir', dir], { stdio: 'pipe' }); } catch (e) { code = e.status; }
    assert.equal(code, 1);
  } finally { fs.writeFileSync(p, orig); }
});
