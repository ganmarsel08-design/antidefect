// Этап 8 — страж механической эквивалентности (ревью ChatGPT к a0b2681 и 7a9b4fa).
// Опора — НЕЗАВИСИМЫЙ фиксированный манифест fixtures/stage8/eq/manifest.json (его хэш записан здесь), а не G.TRANSFORMS:
// генератор обязан совпадать с манифестом; копии проверяются по манифесту; уровни 2–3 — по явно записанному диффу
// относительно ЗАМОРОЖЕННЫХ файлов этапа 7 (их хэши тоже в манифесте).
// Только синтетические данные.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const G = require('./tools/build-stage8eq.js');
const ROOT = path.resolve(__dirname, '..', '..');
const ORIG = ['stage7-extract.test.js', 'stage7-case.test.js', 'stage7-review.test.js'];
const MANIFEST_PATH = path.join(__dirname, 'fixtures/stage8/eq/manifest.json');
const MANIFEST_SHA256 = 'b5522240c739b585ada9ce1ea143a9d9b1418e11a9650b378b02d9055b37f499'; // изменение манифеста требует правки стража — видно в ревью
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const M = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const J = p => JSON.parse(fs.readFileSync(p, 'utf8'));
function diff(x, y, p = '') {
  const o = [];
  if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !Array.isArray(y)) {
    for (const k of [...new Set([...Object.keys(x), ...Object.keys(y)])].sort()) {
      if (!(k in x)) o.push(['+', p + '/' + k, y[k]]); else if (!(k in y)) o.push(['-', p + '/' + k, x[k]]); else o.push(...diff(x[k], y[k], p + '/' + k));
    }
  } else if (Array.isArray(x) && Array.isArray(y) && x.length === y.length) x.forEach((u, i) => o.push(...diff(u, y[i], p + '/' + i)));
  else if (JSON.stringify(x) !== JSON.stringify(y)) o.push(['~', p, x, y]);
  return o;
}
// Применение преобразований строго по манифесту (независимая реализация, не код генератора)
function applyManifest(f, src) {
  let s = src;
  for (const t of M.transforms.filter(x => x.file === f)) {
    const n = s.split(t.from).length - 1;
    if (n !== t.count) throw new Error(`${f}: ${t.id} — вхождений ${n}, по манифесту ${t.count}`);
    s = s.split(t.from).join(t.to);
  }
  return `// СГЕНЕРИРОВАНО build-stage8eq.js из engine/test/${f} — НЕ РЕДАКТИРОВАТЬ. Отличия от оригинала — только TRANSFORMS (S8-1…S8-3).\n` + s;
}

test('манифест не изменён (хэш), оригиналы и замороженные файлы этапа 7 совпадают с записанными хэшами', () => {
  assert.equal(sha(fs.readFileSync(MANIFEST_PATH)), MANIFEST_SHA256);
  for (const [f, h] of Object.entries(M.originals)) assert.equal(sha(fs.readFileSync(path.join(__dirname, f))), h, f);
  for (const [f, h] of Object.entries(M.frozen_stage7)) assert.equal(sha(fs.readFileSync(path.join(__dirname, 'fixtures/stage7', f))), h, f);
});

test('генератор совпадает с манифестом: те же преобразования и изменения, ничего лишнего', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(G.TRANSFORMS)), M.transforms);
  assert.deepEqual(G.CHANGES.map(c => ({ id: c.id, history: c.history, field: c.field })), M.changes);
});

test('копии тестов = оригинал этапа 7 + преобразования манифеста (независимое применение), побайтно', () => {
  for (const f of ORIG) assert.equal(fs.readFileSync(path.join(__dirname, f.replace('stage7-', 'stage8eq-')), 'utf8'), applyManifest(f, fs.readFileSync(path.join(__dirname, f), 'utf8')), f);
});

test('уровни 2–3 этапа 8 отличаются от ЗАМОРОЖЕННЫХ файлов этапа 7 ровно записанным диффом (79 исходов, оценки пусты)', () => {
  for (const [f, exp] of Object.entries(M.expected_diff_vs_stage7)) assert.deepEqual(diff(J(path.join(__dirname, 'fixtures/stage7', f)), J(path.join(__dirname, 'fixtures/stage8/eq', f))), exp, f);
  const k = J(path.join(__dirname, 'fixtures/stage8/eq/stage7-clinical-assessment-template.json')).histories.flatMap(h => h.key_items);
  assert.equal(k.length, 79); assert.ok(k.every(x => x.doctor_assessment === null && x.doctor_comment === null && x.assessed_by === null && x.assessed_at === null));
});

test('249 позиций этапа 7 = 247 сохранённых + 2 явно отрицательных с ID (не извлекаются кандидатом)', () => {
  const a = J(path.join(__dirname, 'fixtures/stage7/stage7-extraction-gold.json')), b = J(path.join(__dirname, 'fixtures/stage8/eq/stage7-extraction-gold.json'));
  const n = x => x.histories.reduce((s, h) => s + h.items.length, 0);
  assert.equal(n(a), M.values.stage7_total); assert.equal(n(b), M.values.kept);
  assert.equal(M.values.kept + M.values.negative.length, M.values.stage7_total);
  const X = require('../extract/extract.js');
  for (const ng of M.values.negative) {
    const h = b.histories.find(x => x.id === ng.history);
    assert.ok(!h.items.some(i => i.field === ng.field), ng.id); assert.ok(h.absent.some(x => x.f === ng.field), ng.id);
    assert.ok(a.histories.find(x => x.id === ng.history).items.some(i => i.field === ng.field), ng.id + ' было в этапе 7');
    assert.ok(!X.extract(h.text, { tz: '+05:00' }).candidates.some(c => c.field === ng.field), ng.id + ': кандидат не извлекается');
  }
});

// --check генератора как реальный процесс: ненулевой код выхода на испорченной копии
function checkAgainst(mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eq-'));
  for (const [p, s] of Object.entries(G.build())) { const q = path.join(dir, path.relative(ROOT, p)); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, s); }
  if (mutate) mutate(dir);
  return spawnSync(process.execPath, [path.join(__dirname, 'tools/build-stage8eq.js'), '--check'], { encoding: 'utf8', env: Object.assign({}, process.env, { STAGE8EQ_CHECK_ROOT: dir }) });
}
test('--check: неиспорченная копия — код 0', () => { assert.equal(checkAgainst().status, 0); });
const COPY_MUT = [
  ['оператор equal → ok(true)', s => s.replace('assert.equal(ok, 247);', 'assert.ok(true);')],
  ['аргумент 247 → 246', s => s.replace('assert.equal(ok, 247);', 'assert.equal(ok, 246);')],
  ['удаление теста', s => s.replace(/\ntest\('каждый кандидат[\s\S]*?\n\}\);\n/, '\n')],
  ['deepEqual(errors, []) → ok(true)', s => s.replace('assert.deepEqual(errors, []);', 'assert.ok(true);')],
];
for (const [name, mut] of COPY_MUT) {
  test(`мутация копии: --check завершается ненулевым кодом и страж (независимое применение) расходится: ${name}`, () => {
    const rel = 'engine/test/stage8eq-extract.test.js';
    const r = checkAgainst(dir => { const q = path.join(dir, rel), s = fs.readFileSync(q, 'utf8'), m = mut(s); assert.notEqual(m, s, 'мутация не применилась'); fs.writeFileSync(q, m); });
    assert.notEqual(r.status, 0); assert.match(r.stderr, /отличается: engine\/test\/stage8eq-extract\.test\.js/);
    assert.notEqual(mut(fs.readFileSync(path.join(ROOT, rel), 'utf8')), applyManifest('stage7-extract.test.js', fs.readFileSync(path.join(__dirname, 'stage7-extract.test.js'), 'utf8')));
  });
}
test('мутация уровня 2 (изменён исход правила) — --check ненулевой и дифф с замороженным этапом 7 не совпадает с манифестом', () => {
  const rel = 'engine/test/fixtures/stage8/eq/stage7-engine-technical.json';
  const r = checkAgainst(dir => { const q = path.join(dir, rel), o = J(q); o.histories[0].all_rules[0].label = 'соответствие-мутация'; fs.writeFileSync(q, JSON.stringify(o, null, 1) + '\n'); });
  assert.notEqual(r.status, 0);
  const o = J(path.join(ROOT, rel)); o.histories[0].all_rules[0].label = 'соответствие-мутация';
  assert.notDeepEqual(diff(J(path.join(__dirname, 'fixtures/stage7/stage7-engine-technical.json')), o), M.expected_diff_vs_stage7['stage7-engine-technical.json']);
});

// Мутации самого генератора (контрпример рецензента: разрешённый ID с подменой утверждения)
test('мутация генератора: TRANSFORMS.push с разрешённым ID «S8-3», подменяющий утверждение, — страж ловит', () => {
  const bad = { id: 'S8-3', file: 'stage7-extract.test.js', from: 'assert.deepEqual(errors, []);', to: 'assert.ok(true);', count: 2 };
  G.TRANSFORMS.push(bad);
  try {
    const s = fs.readFileSync(path.join(__dirname, 'stage7-extract.test.js'), 'utf8');
    const n = s.split(bad.from).length - 1; bad.count = n; // корректный счёт — генератор примет
    const forged = G.transformFile('stage7-extract.test.js');
    assert.notDeepEqual(JSON.parse(JSON.stringify(G.TRANSFORMS)), M.transforms, 'расхождение с манифестом');
    assert.notEqual(forged, applyManifest('stage7-extract.test.js', s), 'копия по поддельному генератору не равна копии по манифесту');
  } finally { G.TRANSFORMS.pop(); }
});
test('мутация генератора: изменено to у S8-3 — страж ловит', () => {
  const t = G.TRANSFORMS.find(x => x.id === 'S8-3'), old = t.to; t.to = 'assert.ok(true);';
  try { assert.notDeepEqual(JSON.parse(JSON.stringify(G.TRANSFORMS)), M.transforms); } finally { t.to = old; }
});
test('мутация генератора: добавлено изменение эталона (третье значение убрано) — страж ловит', () => {
  G.CHANGES.push({ id: 'S8-2', history: 'СИН-СЕП-03', field: 'weight_kg', why: 'мутация' });
  try { assert.notDeepEqual(G.CHANGES.map(c => ({ id: c.id, history: c.history, field: c.field })), M.changes); } finally { G.CHANGES.pop(); }
});
test('неверный счёт или недопустимый ID отвергается генератором', () => {
  G.TRANSFORMS.push({ id: 'чужое', file: 'stage7-extract.test.js', from: 'assert', to: 'assert', count: 1 });
  try { assert.throws(() => G.transformFile('stage7-extract.test.js'), /недопустимое преобразование/); } finally { G.TRANSFORMS.pop(); }
  const t = G.TRANSFORMS.find(x => x.id === 'S8-3'); const c = t.count; t.count = 2;
  try { assert.throws(() => G.transformFile('stage7-extract.test.js'), /вхождений/); } finally { t.count = c; }
});

test('генератор с пустым списком изменений воспроизводит уровни 2–3 этапа 7 побайтно (подмена каталога не меняет логику)', () => {
  const saved = G.CHANGES.splice(0);
  try {
    const gold = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage7/stage7-extraction-gold.json'), 'utf8'));
    const vmDir = require('vm');
    const src = fs.readFileSync(path.join(__dirname, 'tools/build-stage7-gold.js'), 'utf8');
    const written = {};
    const fsShim = { readFileSync: (p, e) => (path.basename(p) === 'stage7-extraction-gold.json' ? JSON.stringify(gold) : fs.readFileSync(p, e)), writeFileSync: (p, s) => { written[path.basename(p)] = s; }, existsSync: () => false };
    vmDir.runInNewContext(src, { require: m => (m === 'fs' ? fsShim : require(m)), __dirname: path.join(__dirname, 'tools'), process: { argv: ['node', 'x'], exit() {} }, console: { log() {}, error() {} }, JSON, Object, String, Array, Set, Map });
    for (const f of ['stage7-engine-technical.json', 'stage7-clinical-assessment-template.json']) assert.equal(written[f], fs.readFileSync(path.join(__dirname, 'fixtures/stage7', f), 'utf8'), f);
  } finally { G.CHANGES.push(...saved); }
});

test('S8-4 не трогается: в копиях нет автоподтверждения времени', () => {
  for (const f of ORIG) {
    const s = fs.readFileSync(path.join(__dirname, f.replace('stage7-', 'stage8eq-')), 'utf8');
    assert.ok(!/time_confirmation|time_basis|подтверждение времени/.test(s.replace(fs.readFileSync(path.join(__dirname, f), 'utf8'), '')), f);
  }
  assert.ok(G.TRANSFORMS.every(t => !/time|время/i.test(t.to) || t.id === 'S8-3'));
});

test('S8-3: отрицательные случаи — без единицы и по массе из другой записи', () => {
  const X = require('../extract/extract.js');
  const by = t => new Map(X.extract(t, { tz: '+05:00' }).candidates.map(c => [c.field, c]));
  assert.ok(!by('21.09.2026 09:00 — назначено: гента 7 в/в.').has('gentamicin_dose_mg'), 'без единицы');
  const r = by('20.09.2026 18:20 — масса 1,90 кг.\n21.09.2026 09:00 — назначено: гентамицин 7,6 мг в/в.');
  assert.equal(r.get('gentamicin_dose_mg').value, 7.6);
  assert.ok(!r.has('gentamicin_initial_dose_mg_kg'), 'доза на кг по чужой массе не вычисляется');
});
