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
test('состав: число тестов в каждом файле = манифест, без skip/todo/cancelled', { timeout: 900000 }, () => {
  const env = Object.assign({}, process.env); delete env.NODE_TEST_CONTEXT;
  for (const [f, n] of Object.entries(M.files)) {
    if (f === 'stage8-s84-mutations.test.js' || f === 'stage8-s84-map.test.js') {   // тяжёлые файлы (дочерние запуски): счёт по тексту
      const cnt = (fs.readFileSync(path.join(__dirname, f), 'utf8').match(/^test\(/gm) || []).length;
      assert.equal(cnt, n, f); continue;
    }
    const out = cp.spawnSync(process.execPath, ['--test', '--test-reporter=tap', path.join(__dirname, f)], { env, encoding: 'utf8', timeout: 300000 }).stdout;
    const g = k => Number((out.match(new RegExp('^# ' + k + ' (\\d+)', 'm')) || [])[1]);
    assert.equal(g('tests'), n, f + ': число тестов'); assert.equal(g('pass'), n, f + ': pass');
    for (const k of ['fail', 'skipped', 'todo', 'cancelled']) assert.equal(g(k), 0, f + ': ' + k);
  }
});
