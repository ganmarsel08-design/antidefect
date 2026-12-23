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
const MANIFEST_PATH = process.env.STAGE8EQ_MANIFEST || path.join(__dirname, 'fixtures/stage8/eq/manifest.json'); // подмена — только для теста самого стража
const MANIFEST_SHA256 = 'ccdc8a661b6859d57afae46f51e97a7bcb61651c1947fb544604f0b0ae8fda30'; // изменение манифеста требует правки стража — видно в ревью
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
// Уровень 1: дифф по историям, значения сопоставляются по полю — изменение любого сохранённого value/fragments/timeline/absent/text видно
function goldDiff(a, b) {
  const pick = (o, skip) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== skip));
  const o = [...diff(pick(a, 'histories'), pick(b, 'histories'), '')];
  if (a.histories.length !== b.histories.length) o.push(['история', 'число']);
  a.histories.forEach((ha, i) => {
    const hb = b.histories[i] || {}, p = '/histories/' + ha.id;
    if (hb.id !== ha.id) o.push(['история', p]);
    o.push(...diff(pick(ha, 'items'), pick(hb, 'items'), p));
    const ib = Object.fromEntries((hb.items || []).map(x => [x.field, x]));
    o.push(...diff(Object.fromEntries(ha.items.map(x => [x.field, x])), ib, p + '/items'));
    if (JSON.stringify(ha.items.filter(x => x.field in ib).map(x => x.field)) !== JSON.stringify((hb.items || []).map(x => x.field))) o.push(['порядок', p]);
  });
  return o;
}
// Применение преобразований строго по манифесту (независимая реализация, не код генератора)
function applyManifest(f, src) {
  let s = src;
  { // замены S8-4 по строкам оригинала (с конца): sha256 текста, границы блока, содержимое — из манифеста
    const L = s.split('\n');
    for (const r of M.s84_replacements.filter(x => x.file === f).sort((a, b) => b.start_line - a.start_line)) {
      const text = L.slice(r.start_line - 1, r.end_line).join('\n');
      if (sha(text) !== r.sha256) throw new Error(`${f}: строки ${r.start_line}–${r.end_line} не совпадают с записанным sha256`);
      L.splice(r.start_line - 1, r.end_line - r.start_line + 1, r.replacement);
    }
    s = L.join('\n');
  }
  for (const t of M.transforms.filter(x => x.file === f)) {
    const n = s.split(t.from).length - 1;
    if (n !== t.count) throw new Error(`${f}: ${t.id} — вхождений ${n}, по манифесту ${t.count}`);
    s = s.split(t.from).join(t.to);
  }
  return `// СГЕНЕРИРОВАНО build-stage8eq.js из engine/test/${f} — НЕ РЕДАКТИРОВАТЬ. Отличия от оригинала — только TRANSFORMS (S8-1…S8-3, S8-5) и замены S8-4.\n` + s;
}

test('манифест не изменён (хэш), оригиналы и замороженные файлы этапа 7 совпадают с записанными хэшами', () => {
  assert.equal(sha(fs.readFileSync(MANIFEST_PATH)), MANIFEST_SHA256);
  for (const [f, h] of Object.entries(M.originals)) assert.equal(sha(fs.readFileSync(path.join(__dirname, f))), h, f);
  for (const [f, h] of Object.entries(M.frozen_stage7)) assert.equal(sha(fs.readFileSync(path.join(__dirname, 'fixtures/stage7', f))), h, f);
});

test('генератор совпадает с манифестом: те же преобразования и изменения, ничего лишнего', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(G.TRANSFORMS)), M.transforms);
  assert.deepEqual(G.CHANGES.map(c => ({ id: c.id, history: c.history, field: c.field })), M.changes);
  assert.deepEqual(JSON.parse(JSON.stringify(G.S84_REPLACEMENTS)), M.s84_replacements);
});

test('копии тестов = оригинал этапа 7 + преобразования манифеста (независимое применение), побайтно', () => {
  for (const f of ORIG) assert.equal(fs.readFileSync(path.join(__dirname, f.replace('stage7-', 'stage8eq-')), 'utf8'), applyManifest(f, fs.readFileSync(path.join(__dirname, f), 'utf8')), f);
});

test('все три файла эталона этапа 8 отличаются от ЗАМОРОЖЕННЫХ файлов этапа 7 ровно записанным диффом; ключевых исходов 78, оценки пусты', () => {
  const ex = 'stage7-extraction-gold.json';
  assert.deepEqual(goldDiff(J(path.join(__dirname, 'fixtures/stage7', ex)), J(path.join(__dirname, 'fixtures/stage8/eq', ex))), M.expected_diff_vs_stage7[ex], ex);
  for (const f of ['stage7-engine-technical.json', 'stage7-clinical-assessment-template.json']) assert.deepEqual(diff(J(path.join(__dirname, 'fixtures/stage7', f)), J(path.join(__dirname, 'fixtures/stage8/eq', f))), M.expected_diff_vs_stage7[f], f);
  const k = J(path.join(__dirname, 'fixtures/stage8/eq/stage7-clinical-assessment-template.json')).histories.flatMap(h => h.key_items);
  assert.equal(k.length, M.values.key_items); assert.ok(k.every(x => x.doctor_assessment === null && x.doctor_comment === null && x.assessed_by === null && x.assessed_at === null));
  // в уровне 1 — только удаления значений из CHANGES и их перенос в absent; ни одно сохранённое значение не меняется
  const d1 = M.expected_diff_vs_stage7[ex].filter(e => /\/items\//.test(e[1]));
  assert.deepEqual(d1.map(e => e[0] + e[1]), M.changes.map(c => '-/histories/' + c.history + '/items/' + c.field).sort((a, b) => d1.map(e => e[0] + e[1]).indexOf(a) - d1.map(e => e[0] + e[1]).indexOf(b)));
});

test('249 позиций этапа 7 = 246 сохранённых + 3 явно отрицательных с ID (не извлекаются кандидатом)', () => {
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
  ['оператор equal → ok(true)', s => s.replace('assert.equal(ok, 246);', 'assert.ok(true);')],
  ['аргумент 246 → 245', s => s.replace('assert.equal(ok, 246);', 'assert.equal(ok, 245);')],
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
for (const [name, mut] of [
  ['изменено value сохранённого значения', o => { o.histories[0].items[0].value = !o.histories[0].items[0].value; }],
  ['изменена цитата сохранённого значения', o => { o.histories[1].items[2].fragments = [o.histories[1].items[2].fragments[0].slice(1)]; }],
  ['изменён timeline сохранённого значения', o => { const it = o.histories.flatMap(h => h.items).find(i => i.timeline); it.timeline[0].at = null; }],
  ['удалена запись «не извлекается»', o => { o.histories[2].absent.pop(); }],
  ['изменён текст истории', o => { o.histories[3].text += ' '; }],
]) {
  test(`мутация уровня 1 с регенерацией: ${name} — дифф с замороженным этапом 7 расходится с манифестом и --check ненулевой`, () => {
    const rel = 'engine/test/fixtures/stage8/eq/stage7-extraction-gold.json';
    const o = J(path.join(ROOT, rel)); mut(o);
    assert.notDeepEqual(goldDiff(J(path.join(__dirname, 'fixtures/stage7/stage7-extraction-gold.json')), o), M.expected_diff_vs_stage7['stage7-extraction-gold.json']);
    const r = checkAgainst(dir => fs.writeFileSync(path.join(dir, rel), JSON.stringify(o, null, 1) + '\n'));
    assert.notEqual(r.status, 0); assert.match(r.stderr, /stage7-extraction-gold\.json/);
  });
}
test('полный страж как процесс: на испорченном манифесте завершается ненулевым кодом', { skip: !!process.env.STAGE8EQ_MANIFEST }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eqg-'));
  const tmpMan = path.join(dir, 'manifest.json'); const m = J(MANIFEST_PATH); m.transforms[0].to += ' '; fs.writeFileSync(tmpMan, JSON.stringify(m, null, 1) + '\n');
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', __filename], { encoding: 'utf8', env: (() => { const e = Object.assign({}, process.env, { STAGE8EQ_MANIFEST: tmpMan }); delete e.NODE_TEST_CONTEXT; return e; })() });
  assert.equal(r.status, 1, r.stdout.slice(-500)); assert.match(r.stdout, /not ok \d+ - манифест не изменён/);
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

// Замены S8-4: из копий удалены ровно 18 тестов карты — и ничего другого
const MAP84 = J(path.join(__dirname, 'fixtures/stage8/s84/test-map.json'));
const orig = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const cop = f => fs.readFileSync(path.join(__dirname, f.replace('stage7-', 'stage8eq-')), 'utf8');
test('замены S8-4: блоки покрывают ровно 18 строк карты, по одному разу, остальное не затронуто', () => {
  const rows = M.s84_replacements.flatMap(r => r.rows).sort((a, b) => a - b);
  assert.deepEqual(rows, MAP84.rows.map(r => r.n));
  assert.equal(rows.length, 18);
  assert.deepEqual(M.s84_replacements.map(r => r.file).filter((f, i, a) => a.indexOf(f) === i).sort(), ['stage7-case.test.js', 'stage7-review.test.js']);
  for (const r of M.s84_replacements) {
    const L = orig(r.file).split('\n'), blk = L.slice(r.start_line - 1, r.end_line);
    assert.equal(sha(blk.join('\n')), r.sha256);
    const loop = blk[0].startsWith('for (const h of EX.histories) {');
    assert.ok(loop || blk[0].startsWith("test('"), 'начало блока: ' + r.start_line);
    assert.equal(blk[blk.length - 1], loop ? '}' : '});', 'конец блока: ' + r.end_line);
    // внутри блока нет других верхнеуровневых конструкций
    assert.ok(blk.slice(1, -1).every(l => l === '' || /^\s/.test(l) || l.startsWith('//')), 'вложенность блока ' + r.start_line);
    // блок содержит названия всех своих строк карты
    for (const n of r.rows) { const row = MAP84.rows.find(x => x.n === n); assert.ok(blk.join('\n').includes(loop ? 'сквозной путь ' : row.src[1]), `строка ${n} не в блоке`); }
    assert.equal(r.rows.length > 1, loop);
    if (loop) assert.equal(r.rows.length, J(path.join(__dirname, 'fixtures/stage7/stage7-extraction-gold.json')).histories.length, 'цикл по историям = число строк карты');
    // заменяющая строка — только комментарий установленного вида без слов о времени
    assert.equal(r.replacement, `// S8-4: строки карты ${r.rows.join(', ')} заменены тестами stage8-s84-expert.test.js (fixtures/stage8/s84/test-map.json)`);
  }
});
test('замены S8-4: в копиях нет удалённых тестов, остальные тесты оригинала на месте, число test( уменьшилось ровно на число блоков', () => {
  for (const f of ['stage7-case.test.js', 'stage7-review.test.js']) {
    const o = orig(f), c = cop(f), rs = M.s84_replacements.filter(r => r.file === f);
    const topTests = s => s.split('\n').filter(l => /^test\(/.test(l) || /^  test\(`/.test(l)).length;
    assert.equal(topTests(c), topTests(o) - rs.length, f);
    for (const row of MAP84.rows.filter(r => r.src[0] === f.replace('stage7-', 'stage8eq-'))) assert.ok(!c.includes(row.src[1].startsWith('сквозной') ? 'test(`сквозной путь' : "test('" + row.src[1]), 'остался тест строки ' + row.n);
    for (const r of rs) assert.ok(c.includes(r.replacement));
  }
});
test('мутация: лишний удалённый блок или возвращённый тест — независимое применение расходится с копией', () => {
  const f = 'stage7-case.test.js', c = cop(f);
  const back = c.replace(M.s84_replacements.find(r => r.file === f && r.rows[0] === 1).replacement, orig(f).split('\n').slice(44, 65).join('\n'));
  assert.notEqual(back, applyManifest(f, orig(f)));
  const extra = c.replace(/\ntest\('скрытие правил[\s\S]*?\n\}\);\n/, '\n'); // уже заменён строкой 12: такой блок в копии уже удалён, поэтому мутируем другой — НЭК-03 отсутствует
  assert.equal(extra, c);
  const dropped = c.replace(/\ntest\('значение, внесённое врачом вручную[\s\S]*?\n\}\);\n/, '\n');
  assert.notEqual(dropped, c); assert.notEqual(dropped, applyManifest(f, orig(f)));
});
