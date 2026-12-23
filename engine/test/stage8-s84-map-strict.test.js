// Этап 8, S8-4 — негативные контроли строгой проверки запуска оригинала для карты 18→18 (ревью к ddf5bbe, остаток B20-01).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkSource } = require('./tools/map-source-check');
const rows = [{ n: 1, src: ['x', 'первый'] }, { n: 2, src: ['x', 'второй'] }];
const fail = (n, name, code) => `# Subtest: ${name}\nnot ok ${n} - ${name}\n  ---\n  type: 'test'\n  failureType: 'testCodeFailure'\n  error: 'x'\n  code: '${code || 'ERR_ASSERTION'}'\n  ...\n`;
const okt = (n, name) => `# Subtest: ${name}\nok ${n} - ${name}\n  ---\n  type: 'test'\n  ...\n`;
const tail = (plan, o) => `1..${plan}\n# tests ${plan}\n# suites 0\n# pass ${o.pass}\n# fail ${o.fail}\n# cancelled ${o.c || 0}\n# skipped ${o.s || 0}\n# todo 0\n# duration_ms 1\n`;
const GOOD = 'TAP version 13\n' + okt(1, 'прочий') + fail(2, 'первый случай') + fail(3, 'второй случай') + tail(3, { pass: 1, fail: 2 });
const R = (stdout, o) => Object.assign({ status: 1, signal: null, stdout }, o);
test('полный TAP, оба падения по утверждению, строки карты взаимно-однозначны — замечаний нет', () => { assert.deepEqual(checkSource(R(GOOD), rows, 2), []); });
test('обрыв после всех падений (нет плана и итогов) — отвергается', () => {
  const cut = GOOD.split('1..3')[0]; assert.ok(checkSource(R(cut), rows, 2).some(m => /план|итог/.test(m)));
});
test('завершение по сигналу при полном выводе — отвергается', () => { assert.ok(checkSource(R(GOOD, { status: null, signal: 'SIGTERM' }), rows, 2).some(m => /сигнал/.test(m))); });
test('неверный код выхода (0 и 2) — отвергается', () => {
  assert.ok(checkSource(R(GOOD, { status: 0 }), rows, 2).some(m => /код выхода/.test(m)));
  assert.ok(checkSource(R(GOOD, { status: 2 }), rows, 2).some(m => /код выхода/.test(m)));
});
test('нет упавшего теста строки карты (missing test) — отвергается', () => {
  const g = 'TAP version 13\n' + okt(1, 'прочий') + okt(2, 'ещё') + fail(3, 'первый случай') + tail(3, { pass: 2, fail: 1 });
  const bad = checkSource(R(g), rows, 2); assert.ok(bad.some(m => /ожидалось 2/.test(m)) && bad.some(m => /строка карты 2/.test(m)));
});
test('две строки карты на одно падение / одно падение на две строки (дубль соответствия) — отвергается', () => {
  const dupRows = [{ n: 1, src: ['x', 'первый'] }, { n: 2, src: ['x', 'первый случай'] }];
  assert.ok(checkSource(R(GOOD), dupRows, 2).length > 0);
  const g = 'TAP version 13\n' + fail(1, 'первый случай') + fail(2, 'первый случай') + tail(2, { pass: 0, fail: 2 });
  assert.ok(checkSource(R(g), rows, 2).some(m => /повторяющиеся/.test(m)));
});
test('лишнее падение без строки карты — отвергается', () => {
  const g = 'TAP version 13\n' + fail(1, 'первый случай') + fail(2, 'второй случай') + fail(3, 'посторонний') + tail(3, { pass: 0, fail: 3 });
  assert.ok(checkSource(R(g), rows, 2).some(m => /ожидалось 2/.test(m)) && checkSource(R(g), rows, 2).some(m => /посторонний/.test(m)));
});
test('другая причина падения (посторонняя ошибка выполнения) — отвергается; отказ движка S8-4 по времени записи — допустим', () => {
  const g = 'TAP version 13\n' + fail(1, 'первый случай') + fail(2, 'второй случай', 'ERR_TEST_FAILURE') + tail(2, { pass: 0, fail: 2 });
  assert.ok(checkSource(R(g), rows, 2).some(m => /другой причине/.test(m)));
  const s84 = fail(2, 'второй случай', 'ERR_TEST_FAILURE').replace("error: 'x'", "error: 'confirm: у сведения weight_measured_at время записи врача или время неизвестного типа — подтвердите явно'");
  assert.deepEqual(checkSource(R('TAP version 13\n' + fail(1, 'первый случай') + s84 + tail(2, { pass: 0, fail: 2 })), rows, 2), []);
});
test('пропущенный тест (skip) в прогоне — отвергается', () => {
  const g = 'TAP version 13\n' + okt(1, 'прочий').replace('ok 1 - прочий', 'ok 1 - прочий # SKIP') + fail(2, 'первый случай') + fail(3, 'второй случай') + tail(3, { pass: 0, fail: 2, s: 1 });
  assert.ok(checkSource(R(g), rows, 2).some(m => /skip|пропущ/.test(m)));
});
test('завышенные итоги (tests/pass не совпадают с записями) — отвергается (ревью к 2e28c92)', () => {
  assert.ok(checkSource(R(GOOD.replace('# tests 3', '# tests 999').replace('# pass 1', '# pass 997')), rows, 2).some(m => /не совпадает с разобранными/.test(m)));
  assert.ok(checkSource(R(GOOD + '# tests 3\n'), rows, 2).some(m => /повторный итог/.test(m)));
});
// ── ревью к 0cfac02: Bail out! и вложенная нумерация в проверке карты ──
test('Bail out! перед планом, после плана и во вложенной строке — отвергается', () => {
  assert.ok(checkSource(R(GOOD.replace('1..3\n', 'Bail out! infrastructure failure\n1..3\n')), rows, 2).some(m => /Bail out/.test(m)));
  assert.ok(checkSource(R(GOOD + 'Bail out! x\n'), rows, 2).some(m => /Bail out/.test(m)));
  assert.ok(checkSource(R(GOOD.replace('# Subtest: прочий', '    Bail out! x\n# Subtest: прочий')), rows, 2).some(m => /Bail out/.test(m)));
});
test('вложенная группа с номерами 1,1 при плане 1..2 — отвергается', () => {
  const nest = n2 => 'TAP version 13\n    ok 1 - в\n    not ok ' + n2 + ' - первый случай\n      ---\n      type: \'test\'\n      failureType: \'testCodeFailure\'\n      code: \'ERR_ASSERTION\'\n      ...\n    1..2\n' +
    fail(1, 'группа').replace('type: \'test\'', 'type: \'suite\'') + fail(2, 'второй случай') + tail(2, { pass: 0, fail: 2 });
  assert.ok(checkSource(R(nest(1)), rows, 2).some(m => /не подряд/.test(m)));
  assert.ok(!checkSource(R(nest(2)), rows, 2).some(m => /не подряд/.test(m)));
});
