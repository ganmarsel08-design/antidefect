// Этап 8 — проверка самого контроля этапа 7 (stage7-control.js): авария не должна выглядеть как «ожидаемые падения».
// Подменяет только браузерный сценарий (переменная STAGE7_UI_SCRIPT + флаг --self-test) поддельным скриптом во временной папке.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('child_process');
const fs = require('fs'); const os = require('os'); const path = require('path');
const CTRL = path.join(__dirname, 'tools/stage7-control.js');
const OK_OUT = "console.log('FAIL DOCX СЕП-03: прочитан полностью, найдено 29 сведений');\nconsole.log('этап 7, браузер: 50/51');\n";
function run(body) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctl-')); const f = path.join(dir, 'fake-ui.js'); fs.writeFileSync(f, body);
  const r = spawnSync(process.execPath, [CTRL, '--ui-only', '--self-test'], { encoding: 'utf8', env: Object.assign({}, process.env, { STAGE7_UI_SCRIPT: f }) });
  return { status: r.status, out: r.stdout + r.stderr };
}
test('ожидаемый вывод и ожидаемый код 1 — контроль проходит', () => { const r = run(OK_OUT + 'process.exit(1);\n'); assert.equal(r.status, 0, r.out); });
test('авария после корректного вывода (код 7) — контроль падает', () => { const r = run(OK_OUT + 'process.exit(7);\n'); assert.notEqual(r.status, 0); assert.match(r.out, /код выхода 7/); });
test('код 0 при ожидаемом падении шага — контроль падает', () => { const r = run(OK_OUT + 'process.exit(0);\n'); assert.notEqual(r.status, 0); assert.match(r.out, /код выхода 0/); });
test('прерывание сигналом после корректного вывода — контроль падает', () => { const r = run(OK_OUT + "process.kill(process.pid, 'SIGTERM');\nsetTimeout(() => {}, 1000);\n"); assert.notEqual(r.status, 0); assert.match(r.out, /прерван|код выхода/); });
test('нет итоговой строки — контроль падает', () => { const r = run("console.log('FAIL DOCX СЕП-03: прочитан полностью, найдено 29 сведений');\nprocess.exit(1);\n"); assert.notEqual(r.status, 0); assert.match(r.out, /нет итоговой строки/); });
test('лишний упавший шаг — контроль падает', () => { const r = run("console.log('FAIL что-то ещё');\n" + OK_OUT + 'process.exit(1);\n'); assert.notEqual(r.status, 0); assert.match(r.out, /неожиданно упал/); });

// Штатный прогон: подмена сценария запрещена (ревью ChatGPT к 6a405f5)
function runRaw(args, envAdd) { const r = spawnSync(process.execPath, [CTRL, ...args], { encoding: 'utf8', env: Object.assign({}, process.env, envAdd) }); return { status: r.status, out: r.stdout + r.stderr }; }
test('подмена сценария без --self-test (штатный прогон) — контроль падает', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctl-')); const f = path.join(dir, 'fake-ui.js'); fs.writeFileSync(f, OK_OUT + 'process.exit(1);\n');
  const r = runRaw(['--ui-only'], { STAGE7_UI_SCRIPT: f }); assert.notEqual(r.status, 0); assert.match(r.out, /в штатном прогоне запрещена/);
});
test('подменный сценарий вне временной папки — контроль падает даже в самопроверке', () => {
  const f = path.join(__dirname, 'tools', 'stage7-control.js');
  const r = runRaw(['--ui-only', '--self-test'], { STAGE7_UI_SCRIPT: f }); assert.notEqual(r.status, 0); assert.match(r.out, /во временной папке/);
});
test('самопроверка помечается как не штатный прогон', () => { const r = run(OK_OUT + 'process.exit(1);\n'); assert.match(r.out, /САМОПРОВЕРКА КОНТРОЛЯ/); });

// Поэлементное сравнение значений (контрпримеры рецензента)
const { compareItem } = require('./tools/stage7-control.js');
const TEXT = '08:30 — значение 1. 09:00 — значение 2.';
const frag = (t) => ({ text: t, start: TEXT.indexOf(t), end: TEXT.indexOf(t) + t.length });
const goldTl = { timeline: [{ v: 1, at: '2026-01-01T08:30+05:00', q: '08:30 — значение 1' }] };
test('timeline той же длины, но с другим значением — не совпадает', () => {
  assert.match(compareItem(goldTl, { timeline: [{ v: 2, at: '2026-01-01T08:30+05:00', fragment: frag('08:30 — значение 1') }] }, TEXT), /значение 2/);
});
test('timeline той же длины, но с другим временем — не совпадает', () => {
  assert.match(compareItem(goldTl, { timeline: [{ v: 1, at: '2026-01-01T09:00+05:00', fragment: frag('08:30 — значение 1') }] }, TEXT), /время/);
});
test('timeline с чужим фрагментом — не совпадает', () => {
  assert.match(compareItem(goldTl, { timeline: [{ v: 1, at: '2026-01-01T08:30+05:00', fragment: frag('09:00 — значение 2') }] }, TEXT), /фрагмент/);
});
test('фрагмент с позициями, не соответствующими тексту, — не совпадает', () => {
  assert.match(compareItem(goldTl, { timeline: [{ v: 1, at: '2026-01-01T08:30+05:00', fragment: { text: '08:30 — значение 1', start: 20, end: 38 } }] }, TEXT), /фрагмент/);
});
test('дата в timeline сверяется, если есть в эталоне', () => {
  const g = { timeline: [{ v: false, at: null, date: '2026-01-01', q: 'значение 1' }] };
  assert.match(compareItem(g, { timeline: [{ v: false, at: null, date: '2026-01-02', fragment: frag('значение 1') }] }, TEXT), /дата/);
});
test('точное совпадение timeline — совпадает', () => {
  assert.equal(compareItem(goldTl, { timeline: [{ v: 1, at: '2026-01-01T08:30+05:00', fragment: frag('08:30 — значение 1') }] }, TEXT), null);
});
test('значение совпало, но источник другой — не совпадает', () => {
  const g = { value: 1, fragments: ['значение 1'] };
  assert.match(compareItem(g, { value: 1, fragment: '09:00 — значение 2', fragments: [frag('09:00 — значение 2')] }, TEXT), /фрагмент/);
  assert.equal(compareItem(g, { value: 1, fragment: 'значение 1', fragments: [frag('значение 1')] }, TEXT), null);
});
test('нет кандидата — не совпадает', () => { assert.equal(compareItem({ value: 1, fragments: [] }, undefined, TEXT), 'нет кандидата'); });
