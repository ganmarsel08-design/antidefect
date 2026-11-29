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
test('штатные пропуски: допустимы только с точным списком названий; другое название/число — авария', () => {
  const sk = GOOD_FAIL.replace('ok 1 - a', 'ok 1 - a # SKIP').replace('# skipped 0', '# skipped 1').replace('# pass 1', '# pass 0');
  assert.equal(verdict(tap(sk), /цитаты/).kind, 'infra');
  assert.equal(verdict(tap(sk), /цитаты/, { allowSkipped: ['a'] }).kind, 'caught');
  assert.equal(verdict(tap(sk), /цитаты/, { allowSkipped: ['другой'] }).kind, 'infra', 'замена одного разрешённого пропуска другим');
  assert.equal(verdict(tap(sk), /цитаты/, { allowSkipped: ['a', 'b'] }).kind, 'infra');
  assert.equal(verdict(tap(GOOD_FAIL), /цитаты/, { allowSkipped: ['a'] }).kind, 'infra');
});
test('состав относительно исходного прогона: пропавший тест — авария, штатный повтор названия допустим', () => {
  assert.equal(verdict(tap(GOOD_FAIL), /цитаты/, { sameNames: ['a', 'проверка цитаты'] }).kind, 'caught');
  assert.equal(verdict(tap(GOOD_FAIL), /цитаты/, { sameNames: ['a', 'проверка цитаты', 'b'] }).kind, 'infra');
  assert.equal(verdict(tap(GOOD_FAIL), /цитаты/, { sameNames: ['a'] }).kind, 'infra');
});

// ── ревью к 2e28c92: точная согласованность итогов с разобранными записями ──
test('контрпример ревью: завышенные «# tests 999 / # pass 998» при одном падении — авария', () => {
  const out = "TAP version 13\nnot ok 1 - expected\n  ---\n  type: 'test'\n  failureType: 'testCodeFailure'\n  code: 'ERR_ASSERTION'\n  ...\n1..1\n# tests 999\n# pass 998\n# fail 1\n# cancelled 0\n# skipped 0\n# todo 0\n";
  const v = verdict({ status: 1, signal: null, stdout: out }, /^expected$/, { names: ['expected'] });
  assert.equal(v.kind, 'infra'); assert.match(v.why, /tests 999/);
  assert.equal(verdict({ status: 1, signal: null, stdout: out.replace('999', '1').replace('998', '0') }, /^expected$/, { names: ['expected'] }).kind, 'caught');
});
test('завышенный pass, заниженный fail, неверные skipped/todo — авария', () => {
  assert.equal(verdict(tap(GOOD_FAIL.replace('# pass 1', '# pass 2')), /цитаты/).kind, 'infra');
  assert.equal(verdict(tap(GOOD_FAIL.replace('# fail 1', '# fail 0')), /цитаты/).kind, 'infra');
  assert.equal(verdict(tap(GOOD_FAIL.replace('# todo 0', '# todo 1')), /цитаты/).kind, 'infra');
});
test('повторный или противоречивый итог — авария', () => {
  assert.equal(verdict(tap(GOOD_FAIL + '# tests 2\n'), /цитаты/).kind, 'infra');
  assert.equal(verdict(tap(GOOD_FAIL + '# fail 0\n'), /цитаты/).kind, 'infra');
  assert.match(verdict(tap(GOOD_FAIL + '# pass 1\n'), /цитаты/).why, /повторный итог/);
});
test('вложенная группа: корректный план — caught; неполный вложенный план и запись после плана — авария', () => {
  const inner = (plan) => ['TAP version 13', '# Subtest: группа', '    # Subtest: внутри ok', '    ok 1 - внутри ok', "      ---", "      type: 'test'", '      ...',
    '    # Subtest: внутри fail', '    not ok 2 - внутри fail', '      ---', "      type: 'test'", "      failureType: 'testCodeFailure'", "      code: 'ERR_ASSERTION'", '      ...', '    1..' + plan,
    'not ok 1 - группа', '  ---', "  type: 'suite'", '  ...', '1..1', '# tests 2', '# suites 1', '# pass 1', '# fail 1', '# cancelled 0', '# skipped 0', '# todo 0', ''].join('\n');
  assert.equal(verdict(tap(inner(2)), /внутри fail/).kind, 'caught');
  assert.equal(verdict(tap(inner(3)), /внутри fail/).kind, 'infra');
  assert.equal(verdict(tap(inner(2).replace('    1..2\n', '')), /внутри fail/).kind, 'infra');
  assert.equal(verdict(tap(inner(2).replace('1..1\n', '1..1\nok 2 - лишний\n')), /внутри fail/).kind, 'infra');
});

// ── ревью к 0cfac02: Bail out! на любом уровне и нумерация во вложенных группах ──
const NEST = (second, extra) => ['TAP version 13', '# Subtest: группа', '    # Subtest: внутри ok', '    ok 1 - внутри ok', '      ---', "      type: 'test'", '      ...',
  '    # Subtest: внутри fail', '    not ok ' + second + ' - внутри fail', '      ---', "      type: 'test'", "      failureType: 'testCodeFailure'", "      code: 'ERR_ASSERTION'", '      ...', ...(extra || []), '    1..2',
  'not ok 1 - группа', '  ---', "  type: 'suite'", '  ...', '1..1', '# tests 2', '# suites 1', '# pass 1', '# fail 1', '# cancelled 0', '# skipped 0', '# todo 0', ''].join('\n');
test('вложенная нумерация: 1,2 — caught; 1,1 и 1,3 — авария', () => {
  assert.equal(verdict(tap(NEST(2)), /внутри fail/).kind, 'caught');
  const d = verdict(tap(NEST(1)), /внутри fail/); assert.equal(d.kind, 'infra'); assert.match(d.why, /не подряд/);
  assert.equal(verdict(tap(NEST(3)), /внутри fail/).kind, 'infra');
});
test('Bail out! на верхнем уровне перед планом, после плана и во вложенной группе — авария', () => {
  const g = tap(GOOD_FAIL);
  assert.equal(verdict(g, /цитаты/).kind, 'caught');
  assert.equal(verdict(tap(GOOD_FAIL.replace('1..2\n', 'Bail out! infrastructure failure\n1..2\n')), /цитаты/).kind, 'infra');
  assert.equal(verdict(tap(GOOD_FAIL.replace('1..2\n', '1..2\nBail out! infrastructure failure\n')), /цитаты/).kind, 'infra');
  const v = verdict(tap(NEST(2, ['    Bail out! stop'])), /внутри fail/); assert.equal(v.kind, 'infra'); assert.match(v.why, /Bail out/);
  assert.equal(verdict(tap(GOOD_FAIL.replace('1..2\n', 'bail out! x\n1..2\n')), /цитаты/).kind, 'infra');
});
test('положительный контроль: реальный вложенный Node TAP с падением — caught; Bail out! в реальном выводе — авария', () => {
  const f = W('nest.test.js', HEAD + "t('группа',async s=>{await s.test('a',()=>{});await s.test('b',()=>{a.equal(1,2)});});");
  const r = run(f); assert.equal(verdict(r, /^b$/).kind, 'caught');
  assert.equal(verdict(Object.assign({}, r, { stdout: r.stdout.replace(/\n1\.\.1\n/, '\nBail out! x\n1..1\n') }), /^b$/).kind, 'infra');
});
