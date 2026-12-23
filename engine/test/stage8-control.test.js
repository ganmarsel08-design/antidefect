// Этап 8 — проверка самого контроля этапа 7 (stage7-control.js): авария не должна выглядеть как «ожидаемые падения».
// Подменяет только браузерный сценарий (переменная STAGE7_UI_SCRIPT + флаг --self-test) поддельным скриптом во временной папке.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path');
const CTRL = path.join(__dirname, 'tools/stage7-control.js');
const EXP = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/stage8/stage7-control-expected.json'), 'utf8'));
// Записанный «ожидаемый обрыв» UI этапа 7 при контракте 0.8 (см. expected_ui.aborted в stage7-control-expected.json)
const AB = EXP.expected_ui.aborted;
const FAILS = new Set(AB.failing.map(x => x.step));
const FAIL_STEP = AB.failing[0].step;
const lineOf = n => (FAILS.has(n) ? 'FAIL ' : 'ok   ') + n;
const stepsOut = steps => steps.map(n => `console.log(${JSON.stringify(lineOf(n))});`).join('\n') + '\n';
const errOut = site => `console.error(${JSON.stringify('page.waitForEvent: Timeout 30000ms exceeded while waiting for event "download"\n    at /x/engine/test/ui/' + site + ':41 {\n  name: \'TimeoutError\'\n}')});\n`;
const ERR = errOut('expert.scenario.js:99');
const OK_OUT = stepsOut(AB.steps) + ERR;
function run(body) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctl-')); const f = path.join(dir, 'fake-ui.js'); fs.writeFileSync(f, body);
  const r = spawnSync(process.execPath, [CTRL, '--ui-only', '--self-test'], { encoding: 'utf8', env: Object.assign({}, process.env, { STAGE7_UI_SCRIPT: f }) });
  return { status: r.status, out: r.stdout + r.stderr };
}
test('записан ровно один обрыв: 22 шага (18 ok, 4 падения S8-4)', () => { assert.equal(AB.steps.length, 22); assert.equal(AB.failing.length, 4); assert.ok(AB.failing.every(x => x.ids.join() === 'S8-4')); assert.equal(AB.exit_status, 1); });
test('ожидаемый обрыв и ожидаемый код 1 — контроль проходит', () => { const r = run(OK_OUT + 'process.exit(1);\n'); assert.equal(r.status, 0, r.out); });
test('авария после корректного вывода (код 7) — контроль падает', () => { const r = run(OK_OUT + 'process.exit(7);\n'); assert.notEqual(r.status, 0); assert.match(r.out, /код выхода 7/); });
test('код 0 при записанном обрыве — контроль падает', () => { const r = run(OK_OUT + 'process.exit(0);\n'); assert.notEqual(r.status, 0); assert.match(r.out, /код выхода 0/); });
test('прерывание сигналом после корректного вывода — контроль падает', () => { const r = run(OK_OUT + "process.kill(process.pid, 'SIGTERM');\nsetTimeout(() => {}, 1000);\n"); assert.notEqual(r.status, 0); assert.match(r.out, /прерван|код выхода/); });
test('сценарий дошёл до итоговой строки (обрыва нет) — контроль падает', () => { const r = run(stepsOut(AB.steps) + "console.log('этап 7, браузер: 18/22');\nprocess.exit(1);\n"); assert.notEqual(r.status, 0); assert.match(r.out, /дошёл до итоговой строки/); });
test('обрыв без ошибки ожидания скачивания — контроль падает', () => { const r = run(stepsOut(AB.steps) + 'process.exit(1);\n'); assert.notEqual(r.status, 0); assert.match(r.out, /нет ошибки|в ошибке нет/); });
test('обрыв в другом месте сценария — контроль падает', () => { const r = run(stepsOut(AB.steps) + errOut('expert.scenario.js:150') + 'process.exit(1);\n'); assert.notEqual(r.status, 0); assert.match(r.out, /обрыв не в/); });
test('обрыв раньше записанного (меньше шагов) — контроль падает', () => { const r = run(stepsOut(AB.steps.slice(0, 10)) + ERR + 'process.exit(1);\n'); assert.notEqual(r.status, 0); assert.match(r.out, /набор\/порядок|ровно один раз/); });
test('лишний упавший шаг — контроль падает', () => { const r = run("console.log('FAIL что-то ещё');\n" + OK_OUT + 'process.exit(1);\n'); assert.notEqual(r.status, 0); assert.match(r.out, /неожиданно упал/); });
test('ожидаемый FAIL с произвольным суффиксом — контроль падает', () => {
  const st = AB.steps.map(n => n === FAIL_STEP ? n + ' (и ещё что-то)' : n);
  const r = run(st.map(n => `console.log(${JSON.stringify((n.startsWith(FAIL_STEP) || FAILS.has(n) ? 'FAIL ' : 'ok   ') + n)});`).join('\n') + '\n' + ERR + 'process.exit(1);\n');
  assert.notEqual(r.status, 0); assert.match(r.out, /неожиданно упал|набор\/порядок/);
});
test('повтор ожидаемого FAIL вместо другого шага — контроль падает', () => {
  const st = AB.steps.slice(); const k = st.findIndex(n => !FAILS.has(n)); st[k] = FAIL_STEP;
  const r = run(stepsOut(st) + ERR + 'process.exit(1);\n');
  assert.notEqual(r.status, 0); assert.match(r.out, /повторяющиеся шаги|ровно один раз/);
});
test('пропущенный шаг при том же обрыве — контроль падает', () => {
  const st = AB.steps.filter((n, i) => i !== 3);
  const r = run(stepsOut(st) + ERR + 'process.exit(1);\n'); assert.notEqual(r.status, 0); assert.match(r.out, /набор\/порядок/);
});
test('переставленные шаги — контроль падает', () => {
  const st = AB.steps.slice(); [st[1], st[2]] = [st[2], st[1]];
  const r = run(stepsOut(st) + ERR + 'process.exit(1);\n'); assert.notEqual(r.status, 0); assert.match(r.out, /набор\/порядок/);
});

// Штатный прогон: подмена сценария запрещена (ревью ChatGPT к 6a405f5)
function runRaw(args, envAdd) { const r = spawnSync(process.execPath, [CTRL, ...args], { encoding: 'utf8', env: Object.assign({}, process.env, envAdd) }); return { status: r.status, out: r.stdout + r.stderr }; }
test('подмена сценария без --self-test (штатный прогон) — контроль падает', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctl-')); const f = path.join(dir, 'fake-ui.js'); fs.writeFileSync(f, OK_OUT + 'process.exit(1);\n');
  const r = runRaw(['--ui-only'], { STAGE7_UI_SCRIPT: f }); assert.notEqual(r.status, 0); assert.match(r.out, /в штатном прогоне запрещена/);
});
test('подменный сценарий вне временной папки — контроль падает даже в самопроверке', () => {
  // путь вне временной папки независимо от того, где лежит копия репозитория (мутационная проверка копирует его во временную папку)
  const f = path.join(path.parse(require('os').tmpdir()).root, 'вне-временной-папки', 'scenario.js');
  assert.ok(!f.startsWith(path.resolve(require('os').tmpdir()) + path.sep));
  const r = runRaw(['--ui-only', '--self-test'], { STAGE7_UI_SCRIPT: f }); assert.notEqual(r.status, 0); assert.match(r.out, /во временной папке/);
});
test('самопроверка помечается как не штатный прогон', () => { const r = run(OK_OUT + 'process.exit(1);\n'); assert.match(r.out, /САМОПРОВЕРКА КОНТРОЛЯ/); });

// Привязка фрагментов к тексту и цитата целиком (контрпримеры рецензента к 1b6cbb7)
const { compareItem, strictQuote, validFragment, quoteOverlapped, quoteCovered, checkJsRun } = require('./tools/stage7-control.js');
const TEXT = '08:30 — значение 1. 09:00 — значение 2. иммуноглобулин назначен. 08:30 — значение 1.';
const at = (t, from = 0) => { const i = TEXT.indexOf(t, from); return { text: t, start: i, end: i + t.length }; };
test('строка без позиций не принимается как источник', () => {
  assert.equal(validFragment('н', TEXT), false);
  assert.equal(quoteOverlapped('назначен', ['н'], TEXT), false);
  assert.match(compareItem({ value: 1, fragments: ['назначен'] }, { value: 1, fragments: ['назначен'] }, TEXT), /без валидной привязки/);
});
test('неверные позиции: нет end, end за текстом, start>=end, нецелые, срез не совпадает', () => {
  const f = at('назначен');
  assert.equal(validFragment({ text: f.text, start: f.start }, TEXT), false);
  assert.equal(validFragment({ text: f.text, start: f.start, end: TEXT.length + 5 }, TEXT), false);
  assert.equal(validFragment({ text: f.text, start: f.end, end: f.start }, TEXT), false);
  assert.equal(validFragment({ text: f.text, start: f.start + 0.5, end: f.end }, TEXT), false);
  assert.equal(validFragment({ text: f.text, start: f.start + 1, end: f.end + 1 }, TEXT), false);
  assert.equal(validFragment({ text: '', start: 0, end: 0 }, TEXT), false);
  assert.equal(validFragment(f, TEXT), true);
});
test('строка вне текста не принимается', () => {
  assert.equal(validFragment({ text: 'чужая строка', start: 0, end: 12 }, TEXT), false);
  assert.equal(quoteOverlapped('чужая строка', [at('назначен')], TEXT), false);
});
test('пустая цитата эталона не засчитывается', () => {
  assert.equal(quoteOverlapped('', [at('назначен')], TEXT), false);
  assert.equal(quoteCovered('', [at('назначен')], TEXT), false);
  assert.match(compareItem({ value: 1, fragments: [] }, { value: 1, fragments: [at('назначен')] }, TEXT), /нет цитаты/);
});
test('усечённый источник (одно слово или символ): уровень этапа 7 — перекрытие есть, строгий уровень — цитата не покрыта', () => {
  const one = at('иммуноглобулин'), ch = { text: 'н', start: TEXT.indexOf('назначен'), end: TEXT.indexOf('назначен') + 1 };
  assert.equal(quoteOverlapped('иммуноглобулин назначен', [one], TEXT), true);
  assert.equal(quoteCovered('иммуноглобулин назначен', [one], TEXT), false);
  assert.equal(quoteCovered('назначен', [ch], TEXT), false);
  assert.match(strictQuote({ value: true, fragments: ['иммуноглобулин назначен'] }, { value: true, fragments: [one] }, TEXT), /не покрыта целиком/);
  assert.equal(strictQuote({ value: true, fragments: ['иммуноглобулин назначен'] }, { value: true, fragments: [at('иммуноглобулин назначен')] }, TEXT), null);
});
test('покрытие несколькими фрагментами без разрыва — покрыто; с разрывом — нет', () => {
  const a = at('иммуноглобулин'), b = at(' назначен'), b2 = at('назначен');
  assert.equal(quoteCovered('иммуноглобулин назначен', [a, b], TEXT), true);
  assert.equal(quoteCovered('иммуноглобулин назначен', [a, b2], TEXT), false);
});
test('повторяющаяся цитата: засчитывается вхождение, к которому привязан фрагмент', () => {
  const q = '08:30 — значение 1', first = at(q), second = at(q, first.end);
  assert.notEqual(first.start, second.start);
  assert.equal(quoteCovered(q, [second], TEXT), true);
  assert.equal(quoteCovered(q, [{ text: q, start: second.start + 1, end: second.end + 1 }], TEXT), false);
});
const goldTl = { timeline: [{ v: 1, at: '2026-01-01T08:30+05:00', q: '08:30 — значение 1' }] };
test('timeline той же длины, но с другим значением — не совпадает', () => {
  assert.match(compareItem(goldTl, { timeline: [{ v: 2, at: '2026-01-01T08:30+05:00', date: '2026-01-01', fragment: at('08:30 — значение 1') }] }, TEXT), /значение 2/);
});
test('timeline той же длины, но с другим временем — не совпадает', () => {
  assert.match(compareItem(goldTl, { timeline: [{ v: 1, at: '2026-01-01T09:00+05:00', date: '2026-01-01', fragment: at('08:30 — значение 1') }] }, TEXT), /время/);
});
test('timeline с чужим фрагментом — не совпадает', () => {
  assert.match(compareItem(goldTl, { timeline: [{ v: 1, at: '2026-01-01T08:30+05:00', date: '2026-01-01', fragment: at('09:00 — значение 2') }] }, TEXT), /не привязан/);
});
test('timeline: дата сверяется (из времени или явной даты эталона)', () => {
  assert.match(compareItem(goldTl, { timeline: [{ v: 1, at: '2026-01-01T08:30+05:00', date: '2026-01-02', fragment: at('08:30 — значение 1') }] }, TEXT), /дата/);
  const g = { timeline: [{ v: false, at: null, date: '2026-01-01', q: 'значение 1' }] };
  assert.match(compareItem(g, { timeline: [{ v: false, at: null, date: '2026-01-02', fragment: at('значение 1') }] }, TEXT), /дата/);
});
test('точное совпадение timeline — совпадает', () => {
  assert.equal(compareItem(goldTl, { timeline: [{ v: 1, at: '2026-01-01T08:30+05:00', date: '2026-01-01', fragment: at('08:30 — значение 1') }] }, TEXT), null);
});
test('значение совпало, но источник другой — не совпадает', () => {
  const g = { value: 1, fragments: ['значение 1'] };
  assert.match(compareItem(g, { value: 1, fragments: [at('09:00 — значение 2')] }, TEXT), /не привязана/);
  assert.equal(compareItem(g, { value: 1, fragments: [at('значение 1')] }, TEXT), null);
});
test('нет кандидата — не совпадает', () => { assert.equal(compareItem({ value: 1, fragments: ['значение 1'] }, undefined, TEXT), 'нет кандидата'); });

// Код выхода прогона тестов (контрпример рецензента: корректный TAP и код 7)
const REL = 'engine/test/stage7-gold.test.js';
const tap = (pass, fail) => Array.from({ length: pass }, (_, i) => `ok ${i + 1} - тест ${i + 1}`).concat(Array.from({ length: fail }, (_, i) => `not ok ${pass + i + 1} - падение ${i + 1}`)).join('\n') + `\n# tests ${pass + fail}\n# pass ${pass}\n# fail ${fail}\n# cancelled 0\n# skipped 0\n# todo 0\n`;
const jsBad = (status, out) => { const b = []; checkJsRun(REL, { status, stdout: out, stderr: '' }, b); return b; };
test('0 падений и код 0 — принято', () => { assert.deepEqual(jsBad(0, tap(EXP.expected_test_counts[REL], 0)), []); });
test('0 падений и код 7 — авария', () => { assert.ok(jsBad(7, tap(EXP.expected_test_counts[REL], 0)).some(x => /код выхода 7/.test(x))); });
test('падения и код 7 при корректном TAP — авария', () => { assert.ok(jsBad(7, tap(EXP.expected_test_counts[REL] - 1, 1)).some(x => /код выхода 7 при упавших тестах/.test(x))); });
test('падения и код 0 — ошибка', () => { assert.ok(jsBad(0, tap(EXP.expected_test_counts[REL] - 1, 1)).some(x => /код выхода 0 при упавших/.test(x))); });
test('повтор ожидаемого падения — ошибка', () => {
  const e = EXP.expected_failing_tests[0]; const n = EXP.expected_test_counts[e.file];
  const out = Array.from({ length: n - 2 }, (_, i) => `ok ${i + 1} - тест ${i + 1}`).concat([`not ok ${n - 1} - ${e.name}`, '  error: ' + e.must_include.join(' '), `not ok ${n} - ${e.name}`, '  error: ' + e.must_include.join(' ')]).join('\n') + `\n# tests ${n}\n# pass ${n - 2}\n# fail 2\n# cancelled 0\n# skipped 0\n# todo 0\n`;
  const b = []; checkJsRun(e.file, { status: 1, stdout: out, stderr: '' }, b); assert.ok(b.some(x => /повтор/.test(x)), JSON.stringify(b));
});
