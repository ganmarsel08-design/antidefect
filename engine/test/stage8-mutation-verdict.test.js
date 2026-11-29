// Этап 8 — проверка классификатора мутаций (ревью к 233973b, блокер 2): авария прогона не должна считаться «пойманной» мутацией.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const { verdict } = require('./tools/mutation-verdict');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-'));
const W = (n, s) => { const f = path.join(dir, n); fs.writeFileSync(f, s); return f; };
const run = (f, opt) => { const env = Object.assign({}, process.env); delete env.NODE_TEST_CONTEXT; return cp.spawnSync(process.execPath, ['--test', '--test-reporter=tap', f], Object.assign({ env, encoding: 'utf8' }, opt)); };
const HEAD = "const t=require('node:test');const a=require('node:assert/strict');\n";
test('зелёный прогон — not_caught', () => { assert.equal(verdict(run(W('g.test.js', HEAD + "t('ok1',()=>{});"))).kind, 'not_caught'); });
test('упал ожидаемый тест — caught; упал другой — unexpected', () => {
  const f = W('r.test.js', HEAD + "t('ок',()=>{});t('проверка цитаты',()=>a.equal(1,2));");
  assert.equal(verdict(run(f), /цитаты/).kind, 'caught'); assert.equal(verdict(run(f)).kind, 'caught');
  assert.equal(verdict(run(f), /время/).kind, 'unexpected');
});
test('таймаут (status=null) — авария, не пойманная мутация', () => {
  const r = run(W('slow.test.js', HEAD + "t('долго',async()=>{await new Promise(r=>setTimeout(r,20000));});"), { timeout: 800 });
  assert.ok(r.error || r.signal || r.status === null); assert.equal(verdict(r).kind, 'infra');
});
test('SIGTERM — авария', () => {
  const r = run(W('kill.test.js', HEAD + "t('убит',()=>{process.kill(process.pid,'SIGTERM');return new Promise(r=>setTimeout(r,5000));});"));
  assert.equal(verdict(r).kind, 'infra', JSON.stringify([r.status, r.signal]));
});
test('синтаксическая ошибка в тестовом файле — авария, не пойманная мутация', () => {
  const r = run(W('syn.test.js', HEAD + "t('x',()=>{ this is not js"));
  assert.notEqual(r.status, 0); assert.equal(verdict(r).kind, 'infra', verdict(r).why);
});
test('обрыв вывода и отсутствие тестов — авария', () => {
  assert.equal(verdict({ status: 1, signal: null, stdout: 'not ok 1 - что-то\n' }).kind, 'infra');
  assert.equal(verdict({ status: 1, signal: null, stdout: '# tests 0\n# pass 0\n# fail 0\n# cancelled 0\n' }).kind, 'infra');
  assert.equal(verdict({ status: 1, signal: null, stdout: '# tests 3\n# pass 2\n# fail 0\n# cancelled 1\n' }).kind, 'infra');
  assert.equal(verdict({ status: 1, signal: null, stdout: '# tests 3\n# pass 3\n# fail 0\n# cancelled 0\n' }).kind, 'infra');
  assert.equal(verdict({ status: 0, signal: null, stdout: '# tests 3\n# pass 2\n# fail 1\n# cancelled 0\nnot ok 3 - x\n' }).kind, 'infra');
});
