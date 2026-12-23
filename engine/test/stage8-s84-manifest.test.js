// Этап 8, S8-4: страж состава набора. Список файлов stage8-s84-*.test.js и число тестов в каждом должны совпасть с записанным вручную
// манифестом (fixtures/stage8/s84/suite-manifest.json); пропущенные/todo тесты не допускаются.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const M = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage8/s84/suite-manifest.json'), 'utf8'));
const SELF = 'stage8-s84-manifest.test.js';
test('состав: набор файлов S8-4 = манифест', () => {
  const have = fs.readdirSync(__dirname).filter(f => /^stage8-s84-.*\.test\.js$/.test(f) && f !== SELF).sort();
  assert.deepEqual(have, Object.keys(M.files).sort());
  assert.equal(Object.values(M.files).reduce((a, b) => a + b, 0), M.total);
  for (const f of M.fixtures) assert.ok(fs.existsSync(path.join(__dirname, 'fixtures/stage8/s84', f)), f);
});
test('состав: каждый файл выполняется целиком (включая карту и мутации), выполненные названия и их число = манифест, без skip/todo/cancelled', { timeout: 1800000 }, () => {
  const env = Object.assign({}, process.env); delete env.NODE_TEST_CONTEXT;
  for (const [f, n] of Object.entries(M.files)) {
    const r = cp.spawnSync(process.execPath, ['--test', '--test-reporter=tap', path.join(__dirname, f)], { env, encoding: 'utf8', timeout: 900000 });
    assert.ok(!r.error && !r.signal && r.status === 0, f + ': завершился сам с кодом 0 ' + (r.error ? r.error.message : r.signal || r.status));
    const out = r.stdout;
    const g = k => Number((out.match(new RegExp('^# ' + k + ' (\\d+)', 'm')) || [])[1]);
    const run = [...out.matchAll(/^(?:not )?ok \d+ - (.+?)\s*$/gm)].map(m => m[1]);
    assert.deepEqual(run, M.tests[f], f + ': выполненные названия = записанный состав (по порядку)');
    assert.equal(new Set(run).size, run.length, f + ': названия не повторяются');
    assert.equal(M.tests[f].length, n, f + ': число в манифесте = длина списка');
    assert.ok(new RegExp('^1\\.\\.' + n + '\\s*$', 'm').test(out), f + ': TAP-план 1..' + n);
    assert.equal(g('tests'), n, f + ': число тестов'); assert.equal(g('pass'), n, f + ': pass');
    for (const k of ['fail', 'skipped', 'todo', 'cancelled']) assert.equal(g(k), 0, f + ': ' + k);
  }
});
