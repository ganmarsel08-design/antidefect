// Этап 8 — проверка проверяющего журнал браузерного сценария (tools/ui-steps-check.js): подмена, пропуск, дубль, перестановка, обрыв.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { check } = require('./tools/ui-steps-check.js');
const S = ['шаг один', 'шаг два', 'шаг три'];
const log = (steps, sum) => steps.map(n => 'ok   ' + n).join('\n') + (sum ? '\n\n' + sum + '\n' : '\n');
const SUM = 'этап 8, эксперт в браузере';
test('точный журнал и код 0 — принят', () => assert.deepEqual(check(log(S, SUM + ': 3/3'), S, SUM, 0), []));
test('упавший шаг, лишний, пропущенный, переставленный, повтор — отклоняются', () => {
  assert.ok(check(log(S, SUM + ': 3/3').replace('ok   шаг два', 'FAIL шаг два'), S, SUM, 0).some(x => /упал шаг/.test(x)));
  assert.ok(check(log([...S, 'лишний'], SUM + ': 4/4'), S, SUM, 0).length);
  assert.ok(check(log(S.slice(1), SUM + ': 2/2'), S, SUM, 0).length);
  assert.ok(check(log([S[1], S[0], S[2]], SUM + ': 3/3'), S, SUM, 0).some(x => /порядок/.test(x)));
  assert.ok(check(log([S[0], S[0], S[2]], SUM + ': 3/3'), S, SUM, 0).some(x => /повторяющиеся/.test(x)));
});
test('нет итоговой строки (обрыв), неполный итог, ненулевой код — отклоняются', () => {
  assert.ok(check(log(S), S, SUM, 1).some(x => /нет итоговой строки/.test(x)));
  assert.ok(check(log(S, SUM + ': 2/3'), S, SUM, 0).some(x => /не все шаги/.test(x)));
  assert.ok(check(log(S, SUM + ': 3/3'), S, SUM, 7).some(x => /код выхода/.test(x)));
  assert.ok(check(log(S, SUM + ': 3/3'), S, 'этап 7, браузер', 0).some(x => /нет итоговой строки/.test(x)));
});
