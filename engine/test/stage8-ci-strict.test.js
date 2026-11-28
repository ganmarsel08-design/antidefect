// Этап 8: негативные проверки строгих контролей CI (итоги TAP, состав файлов, набор карточек). Только синтетика.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { checkTap, checkFiles, FROZEN } = require('./tools/ci-strict');
const { checkCards, EXPECTED } = require('./tools/cards-check');
const TOOL = path.join(__dirname, 'tools', 'ci-strict.js');
const tap = (o = {}) => { const c = Object.assign({ tests: 5, pass: 5, fail: 0, cancelled: 0, skipped: 0, todo: 0 }, o); return 'ok 1 - a\n' + ['tests', 'suites', 'pass', 'fail', 'cancelled', 'skipped', 'todo'].map(k => `# ${k} ${k === 'suites' ? 0 : c[k]}`).join('\n') + '\n# duration_ms 1\n'; };
const proc = (t, a = []) => spawnSync(process.execPath, [TOOL, 'tap', ...a], { input: t, encoding: 'utf8' });

test('нормальный итог принимается', () => { assert.ok(checkTap(tap()).ok); assert.equal(proc(tap()).status, 0); });
for (const [name, o] of [['skipped', { skipped: 1 }], ['todo', { todo: 1 }], ['cancelled', { cancelled: 1 }], ['fail', { fail: 1, pass: 4 }], ['пустой набор', { tests: 0, pass: 0 }], ['pass меньше tests', { pass: 4 }]]) {
  test('итог с нарушением отвергается: ' + name, () => { assert.equal(checkTap(tap(o)).ok, false); assert.equal(proc(tap(o)).status, 1); });
}
test('SKIP/TODO в строке теста отвергается даже при нулевых итогах', () => { assert.equal(checkTap('ok 1 - x # SKIP\n' + tap()).ok, false); assert.equal(checkTap('ok 2 - y # TODO\n' + tap()).ok, false); });
test('нет итогов (не TAP) — отвергается', () => { assert.equal(checkTap('мусор').ok, false); assert.equal(proc('').status, 1); });
test('дублирующийся итог отвергается', () => { assert.equal(checkTap(tap() + '# skipped 0\n').ok, false); });
test('ненулевой код выхода процесса отвергается', () => { assert.equal(checkTap(tap(), { exitCode: 1 }).ok, false); assert.equal(proc(tap(), ['--exit-code', '1']).status, 1); assert.equal(proc(tap(), ['--exit-code', '0']).status, 0); });
test('минимум числа тестов', () => { assert.equal(checkTap(tap({ tests: 3, pass: 3 }), { minTests: 4 }).ok, false); });

function dirWith(files) { const d = fs.mkdtempSync(path.join(os.tmpdir(), 's8ci-')); for (const f of files) fs.writeFileSync(path.join(d, f), ''); return d; }
test('состав файлов: исключаются ровно три утверждённых', () => {
  const d = dirWith([...FROZEN, 'stage7-gold.test.js', 'stage7-docx.test.js', 'rules.test.js']);
  const r = checkFiles(d); assert.ok(r.ok); assert.deepEqual(r.frozen, FROZEN); assert.deepEqual(r.current, ['rules.test.js', 'stage7-docx.test.js', 'stage7-gold.test.js']);
});
test('состав файлов: отсутствие замороженного файла — нарушение', () => { assert.equal(checkFiles(dirWith(['rules.test.js', FROZEN[0], FROZEN[1]])).ok, false); });
test('состав файлов: пустой текущий набор — нарушение', () => { assert.equal(checkFiles(dirWith(FROZEN)).ok, false); });
test('реальный каталог: три замороженных на месте, gold/docx этапа 7 не исключены', () => {
  const r = checkFiles(__dirname); assert.ok(r.ok, r.errs.join()); assert.ok(r.current.includes('stage7-gold.test.js')); assert.ok(r.current.includes('stage7-docx.test.js'));
});
test('карточки: ровно 8 ожидаемых', () => { assert.equal(EXPECTED.length, 8); assert.ok(checkCards(EXPECTED, [...EXPECTED].reverse()).ok); });
test('карточки: пропуск, дубль, лишняя, подмена — нарушение', () => {
  assert.equal(checkCards(EXPECTED, EXPECTED.slice(1)).ok, false);
  assert.equal(checkCards(EXPECTED, [...EXPECTED.slice(1), EXPECTED[1]]).ok, false);
  assert.equal(checkCards(EXPECTED, [...EXPECTED, 'ЛИШНЯЯ']).ok, false);
  assert.equal(checkCards(EXPECTED, [...EXPECTED.slice(1), 'ДРУГАЯ']).ok, false);
  assert.equal(checkCards(EXPECTED.slice(1), EXPECTED).ok, false);
});
