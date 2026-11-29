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

// ── ревью к ddf5bbe: строгий разбор завершённого TAP (отрицательные контроли) ──
const tap = (body, o) => Object.assign({ status: 1, signal: null, stdout: body }, o);
const GOOD_FAIL = [
  'TAP version 13', '# Subtest: a', 'ok 1 - a', '  ---', "  type: 'test'", '  ...',
  '# Subtest: проверка цитаты', 'not ok 2 - проверка цитаты', '  ---', "  type: 'test'", "  failureType: 'testCodeFailure'", "  code: 'ERR_ASSERTION'", '  ...',
  '1..2', '# tests 2', '# suites 0', '# pass 1', '# fail 1', '# cancelled 0', '# skipped 0', '# todo 0', '# duration_ms 5', ''].join('\n');
test('контрпример ревью: «not ok» с итогами, но без TAP version/плана/pass/skipped/todo/диагностики — авария', () => {
  assert.equal(verdict({ status: 1, stdout: 'not ok 1 - expected\n# tests 1\n# fail 1\n# cancelled 0\n' }, /expected/).kind, 'infra');
});
test('полный TAP с ожидаемым падением по утверждению — caught', () => {
  assert.equal(verdict(tap(GOOD_FAIL), /цитаты/).kind, 'caught');
});
test('обрыв после падения (нет плана и итогов) — авария', () => {
  assert.equal(verdict(tap(GOOD_FAIL.split('1..2')[0]), /цитаты/).kind, 'infra');
});
test('нет плана верхнего уровня — авария', () => { assert.equal(verdict(tap(GOOD_FAIL.replace('1..2\n', '')), /цитаты/).kind, 'infra'); });
test('нет строки «TAP version 13» — авария', () => { assert.equal(verdict(tap(GOOD_FAIL.replace('TAP version 13\n', '')), /цитаты/).kind, 'infra'); });
test('план не равен числу записей — авария', () => { assert.equal(verdict(tap(GOOD_FAIL.replace('1..2', '1..3')), /цитаты/).kind, 'infra'); });
test('пропущенный тест (skip) — авария', () => {
  assert.equal(verdict(tap(GOOD_FAIL.replace('ok 1 - a', 'ok 1 - a # SKIP').replace('# skipped 0', '# skipped 1').replace('# pass 1', '# pass 0')), /цитаты/).kind, 'infra');
  assert.equal(verdict(tap(GOOD_FAIL.replace('# skipped 0', '# skipped 1')), /цитаты/).kind, 'infra');
});
test('todo — авария', () => { assert.equal(verdict(tap(GOOD_FAIL.replace('# todo 0', '# todo 1')), /цитаты/).kind, 'infra'); });
test('отменённый тест — авария', () => { assert.equal(verdict(tap(GOOD_FAIL.replace('# cancelled 0', '# cancelled 1')), /цитаты/).kind, 'infra'); });
test('упал другой тест, а не ожидаемый — unexpected', () => { assert.equal(verdict(tap(GOOD_FAIL), /время/).kind, 'unexpected'); });
test('ожидаемый тест упал не по утверждению (TypeError/сбой), а по ошибке выполнения — unexpected', () => {
  const t = tap(GOOD_FAIL.replace("code: 'ERR_ASSERTION'", "code: 'ERR_TEST_FAILURE'"));
  assert.equal(verdict(t, /цитаты/).kind, 'unexpected');
  assert.match(verdict(t, /цитаты/).why, /не по утверждению/);
});
test('неверный код выхода (2, а не 1) и код 0 при падении — авария', () => {
  assert.equal(verdict(tap(GOOD_FAIL, { status: 2 }), /цитаты/).kind, 'infra');
  assert.equal(verdict(tap(GOOD_FAIL, { status: 0 }), /цитаты/).kind, 'infra');
});
test('точный состав: пропавший, лишний и повторяющийся тест — авария; полный состав — caught', () => {
  assert.equal(verdict(tap(GOOD_FAIL), /цитаты/, { names: ['a', 'проверка цитаты'] }).kind, 'caught');
  assert.equal(verdict(tap(GOOD_FAIL), /цитаты/, { names: ['a', 'проверка цитаты', 'исчез'] }).kind, 'infra');
  assert.equal(verdict(tap(GOOD_FAIL), /цитаты/, { names: ['a'] }).kind, 'infra');
  const dup = GOOD_FAIL.replace('# Subtest: проверка цитаты\nnot ok 2 - проверка цитаты', '# Subtest: a\nnot ok 2 - a').replace(/1\.\.2/, '1..2');
  assert.equal(verdict(tap(dup), undefined, { names: ['a'] }).kind, 'infra');
});
test('зелёный полный TAP — not_caught; зелёный без плана — авария', () => {
  const green = GOOD_FAIL.replace(/# Subtest: проверка цитаты[\s\S]*?  \.\.\.\n(?=1\.\.2)/, '').replace('1..2', '1..1').replace('# tests 2', '# tests 1').replace('# fail 1', '# fail 0');
  assert.equal(verdict(tap(green, { status: 0 })).kind, 'not_caught');
  assert.equal(verdict(tap(green.replace('1..1\n', ''), { status: 0 })).kind, 'infra');
});
test('штатные пропуски: допустимы только в заданном числе; больше или меньше — авария', () => {
  const sk = GOOD_FAIL.replace('ok 1 - a', 'ok 1 - a # SKIP').replace('# skipped 0', '# skipped 1').replace('# pass 1', '# pass 0');
  assert.equal(verdict(tap(sk), /цитаты/).kind, 'infra');
  assert.equal(verdict(tap(sk), /цитаты/, { allowSkipped: 1 }).kind, 'caught');
  assert.equal(verdict(tap(sk), /цитаты/, { allowSkipped: 2 }).kind, 'infra');
  assert.equal(verdict(tap(GOOD_FAIL), /цитаты/, { allowSkipped: 1 }).kind, 'infra');
});
test('состав относительно исходного прогона: пропавший тест — авария, штатный повтор названия допустим', () => {
  assert.equal(verdict(tap(GOOD_FAIL), /цитаты/, { sameNames: ['a', 'проверка цитаты'] }).kind, 'caught');
  assert.equal(verdict(tap(GOOD_FAIL), /цитаты/, { sameNames: ['a', 'проверка цитаты', 'b'] }).kind, 'infra');
  assert.equal(verdict(tap(GOOD_FAIL), /цитаты/, { sameNames: ['a'] }).kind, 'infra');
});
