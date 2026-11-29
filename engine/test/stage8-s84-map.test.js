// Этап 8, S8-4: проверка карты соответствия 18 тестов этапа 7 (case/review) → S8-4-тестам (fixtures/stage8/s84/test-map.json).
// Источник каждой строки обязан существовать в ЗАМОРОЖЕННОМ оригинале этапа 7 И падать при контракте 0.8 (запуск оригинала в дочернем процессе),
// а в копии stage8eq — отсутствовать (заменён, см. манифест эквивалентности);
// каждая цель обязана существовать в S8-4-файле; для сквозных путей — ровно по одному ряду на каждую из 9 историй.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MAP = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage8/s84/test-map.json'), 'utf8'));
const D = require('./tools/s84-diagnostics.js');
const { findTest } = require('./tools/test-body.js');
const SUITE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage8/s84/suite-manifest.json'), 'utf8'));
const src = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

test('карта: ровно 18 строк, номера подряд, у каждой строки источник и цель', () => {
  assert.equal(MAP.schema, 'stage8-s84-test-map-1');
  assert.equal(MAP.rows.length, 18);
  MAP.rows.forEach((r, i) => { assert.equal(r.n, i + 1); assert.equal(r.src.length, 2); assert.ok(r.dst.length >= 1); });
});

const orig = f => f.replace('stage8eq', 'stage7');
test('карта: каждый источник есть в замороженном оригинале этапа 7 и заменён в копии stage8eq, каждая цель есть в S8-4-файле', () => {
  for (const r of MAP.rows) {
    assert.ok(src(orig(r.src[0])).includes(r.src[1]) || r.src[1].startsWith('сквозной путь'), 'источник ' + r.n);
    assert.ok(!src(r.src[0]).includes("test('" + r.src[1]) && !src(r.src[0]).includes('test(`сквозной путь'), 'в копии остался тест строки ' + r.n);
    for (const [f, t] of r.dst) {
      // цель — настоящий объявленный тест с утверждениями (не комментарий, не пустое тело) и он входит в записанный независимый состав выполняемых тестов
      const ft = findTest(src(f), t);
      assert.ok(ft, `цель ${r.n}: объявление теста «${t}» не найдено в ${f}`);
      assert.ok(ft.asserts >= 1, `цель ${r.n}: в теле «${t}» нет утверждений`);
      assert.ok((SUITE.tests[f] || []).some(x => x.includes(t)), `цель ${r.n}: «${t}» не входит в состав выполняемых тестов ${f}`);
    }
  }
});

test('карта: сквозные пути — по одному ряду на каждую из 9 историй, цель проверяет движок = эталон для КАЖДОЙ истории', () => {
  const ids = D.EX.histories.map(h => h.id);
  const mapped = MAP.rows.filter(r => r.history).map(r => r.history);
  assert.deepEqual([...mapped].sort(), [...ids].sort());
  assert.match(src('stage8-s84-expert.test.js'), /for \(const h of D\.EX\.histories\) for \(const \[v, i, ref\] of variantsOf\(h\)\)/);
  assert.ok(src('stage8-s84-expert.test.js').includes('движок = технический эталон (кроме утверждённых S8-1/2/5)'));
});

test('карта: источники — ровно те 18 тестов оригиналов этапа 7, которые падают при контракте 0.8 (запуск оригиналов); копии stage8eq зелёные', () => {
  const failing = [];
  for (const f of ['stage7-case.test.js', 'stage7-review.test.js']) {
    const env = Object.assign({}, process.env); delete env.NODE_TEST_CONTEXT;
    const out = cp.spawnSync(process.execPath, ['--test', '--test-reporter=tap', path.join(__dirname, f)], { env, encoding: 'utf8', timeout: 120000 }).stdout;
    for (const m of out.matchAll(/^not ok \d+ - (.+)$/gm)) failing.push([f, m[1]]);
  }
  assert.equal(failing.length, 18, 'падают ровно 18');
  for (const [f, title] of failing) {
    const row = MAP.rows.find(r => orig(r.src[0]) === f && title.includes(r.src[1]));
    assert.ok(row, 'падающий тест без строки карты: ' + title);
  }
  assert.equal(new Set(failing.map(([f, t]) => f + t)).size, 18);
  for (const f of ['stage8eq-case.test.js', 'stage8eq-review.test.js']) {
    const env = Object.assign({}, process.env); delete env.NODE_TEST_CONTEXT;
    const r = cp.spawnSync(process.execPath, ['--test', '--test-reporter=tap', path.join(__dirname, f)], { env, encoding: 'utf8', timeout: 120000 });
    assert.equal(r.status, 0, f + ' должна проходить целиком'); assert.ok(!/^not ok/m.test(r.stdout), f);
  }
});

test('карта ↔ контроль этапа 7: 18 ожидаемых падений stage7-case/review записаны с номером строки карты, названия согласованы', () => {
  const EXP = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage8/stage7-control-expected.json'), 'utf8'));
  const s84 = EXP.expected_failing_tests.filter(t => t.s84_map_row);
  assert.equal(s84.length, 18);
  assert.deepEqual(s84.map(t => t.s84_map_row).sort((a, b) => a - b), MAP.rows.map(r => r.n));
  for (const t of s84) {
    const row = MAP.rows.find(r => r.n === t.s84_map_row);
    assert.ok(t.ids.includes('S8-4'));
    assert.equal(t.file.endsWith(row.src[0].replace('stage8eq', 'stage7')), true, 'файл строки ' + row.n);
    assert.ok(t.name.includes(row.src[1].replace(/^сквозной путь /, 'сквозной путь ')), 'название строки ' + row.n);
  }
  assert.ok(EXP.incompatibilities.some(x => x.id === 'S8-4'));
});

test('поиск теста: название в комментарии, пустое тело, утверждение только в строке и «тест» без объявления не проходят', () => {
  const ok = "test('цель А', () => {\n  assert.equal(1, 1);\n});\n";
  assert.equal(findTest(ok, 'цель А').asserts, 1);
  assert.equal(findTest("// test('цель А', () => { assert.ok(true); });\n", 'цель А'), null, 'комментарий');
  assert.equal(findTest("test('цель А', () => {\n});\n", 'цель А').asserts, 0, 'пустое тело');
  assert.equal(findTest("test('цель А', () => {\n  // assert.ok(true);\n  const s = \"assert.equal(1, 1)\";\n});\n", 'цель А').asserts, 0, 'утверждение в комментарии или строке');
  assert.equal(findTest("const x = 'цель А';\ntest('другое', () => { assert.ok(1); });\n", 'цель А'), null, 'название не в объявлении');
  assert.equal(findTest("for (const h of A) {\n  test(`${h}: цель А`, () => {\n    assert.deepEqual(a, b);\n  });\n}\n", 'цель А').asserts, 1, 'тест в цикле');
});
