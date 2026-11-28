// Этап 8 — страж механической эквивалентности (ревью ChatGPT к a0b2681, п. 1).
// Проверяет, что копии stage8eq-*.test.js и эталон этапа 8 — ровно результат генератора, а генератор меняет только записанное.
// Только синтетические данные.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const G = require('./tools/build-stage8eq.js');
const ROOT = path.resolve(__dirname, '..', '..');
const ORIG = ['stage7-extract.test.js', 'stage7-case.test.js', 'stage7-review.test.js'];

test('копии тестов и эталон этапа 8 побайтно равны результату генератора', () => {
  const files = G.build();
  assert.equal(Object.keys(files).length, 6);
  for (const [p, s] of Object.entries(files)) assert.equal(fs.readFileSync(p, 'utf8'), s, path.relative(ROOT, p));
});

test('обратное применение преобразований восстанавливает оригиналы этапа 7 побайтно', () => {
  for (const f of ORIG) {
    let s = fs.readFileSync(path.join(__dirname, f.replace('stage7-', 'stage8eq-')), 'utf8');
    const head = s.indexOf('\n') + 1; assert.match(s.slice(0, head), /СГЕНЕРИРОВАНО build-stage8eq\.js/); s = s.slice(head);
    for (const t of G.TRANSFORMS.filter(x => x.file === f).slice().reverse()) {
      assert.equal(s.split(t.to).length - 1, t.count, `${f}: ${t.id}`);
      s = s.split(t.to).join(t.from);
    }
    assert.equal(s, fs.readFileSync(path.join(__dirname, f), 'utf8'), f);
  }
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

test('эталон этапа 8 отличается от этапа 7 только записанными изменениями S8-1, S8-2', () => {
  const a = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage7/stage7-extraction-gold.json'), 'utf8'));
  const b = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage8/eq/stage7-extraction-gold.json'), 'utf8'));
  assert.deepEqual(b.stage8_changes.map(c => c.id), ['S8-1', 'S8-2']);
  for (const h of a.histories) {
    const g = b.histories.find(x => x.id === h.id);
    const ch = b.stage8_changes.filter(c => c.history === h.id).map(c => c.field);
    assert.deepEqual(g.items, h.items.filter(i => !ch.includes(i.field)), h.id);
    assert.deepEqual(g.absent.slice(0, h.absent.length), h.absent, h.id);
    assert.deepEqual(g.absent.slice(h.absent.length).map(x => x.f), ch, h.id);
    assert.equal(g.text, h.text, h.id);
  }
  assert.deepEqual(b.corrections, a.corrections);
});

// Мутации стража: каждое из этих изменений копии должно ломать проверку побайтного равенства
const MUT = [
  ['оператор equal → ok(true)', s => s.replace('assert.equal(ok, 247);', 'assert.ok(true);')],
  ['аргумент 247 → 246', s => s.replace('assert.equal(ok, 247);', 'assert.equal(ok, 246);')],
  ['удаление теста', s => s.replace(/\ntest\('каждый кандидат[\s\S]*?\n\}\);\n/, '\n')],
  ['deepEqual → notDeepEqual', s => s.replace('assert.deepEqual(errors, []);', 'assert.notDeepEqual(errors, [1]);')],
];
for (const [name, mut] of MUT) {
  test(`мутация копии ловится стражем: ${name}`, () => {
    const f = path.join(__dirname, 'stage8eq-extract.test.js'), s = fs.readFileSync(f, 'utf8'), m = mut(s);
    assert.notEqual(m, s, 'мутация не применилась');
    assert.notEqual(m, G.build()[f]);
  });
}

test('лишнее или неверное преобразование отвергается генератором', () => {
  G.TRANSFORMS.push({ id: 'чужое', file: 'stage7-extract.test.js', from: 'assert', to: 'assert', count: 1 });
  try { assert.throws(() => G.transformFile('stage7-extract.test.js'), /недопустимое преобразование/); } finally { G.TRANSFORMS.pop(); }
  const t = G.TRANSFORMS.find(x => x.id === 'S8-3'); const c = t.count; t.count = 2;
  try { assert.throws(() => G.transformFile('stage7-extract.test.js'), /вхождений/); } finally { t.count = c; }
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
