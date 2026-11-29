// Этап 8 — классификация прогона тестов во временной копии при мутации (ревью к 233973b, блокер 2).
// «Поймана» = процесс завершился сам (нет error/signal/timeout), есть полный TAP-итог (# tests, # fail, # cancelled),
// ничего не отменено, упал хотя бы один тест и (если задано) именно ожидаемый. Всё остальное — авария инфраструктуры,
// а не доказательство, что проверка работает: таймаут, SIGTERM, синтаксическая ошибка, обрыв вывода, отменённые тесты.
'use strict';
function parseTap(out) {
  const num = k => { const m = new RegExp('^# ' + k + ' (\\d+)\\s*$', 'm').exec(out || ''); return m ? +m[1] : null; };
  const failed = [...(out || '').matchAll(/^\s*not ok \d+ - (.+?)\s*$/gm)].map(m => m[1]);
  return { tests: num('tests'), pass: num('pass'), fail: num('fail'), cancelled: num('cancelled'), failed };
}
// r — результат spawnSync (с encoding), expect — необязательный RegExp названия падающего теста
function verdict(r, expect) {
  if (!r) return { kind: 'infra', why: 'нет результата процесса' };
  if (r.error) return { kind: 'infra', why: 'ошибка запуска/таймаут: ' + r.error.message };
  if (r.signal) return { kind: 'infra', why: 'процесс прерван сигналом ' + r.signal };
  if (r.status === null || r.status === undefined) return { kind: 'infra', why: 'нет кода выхода' };
  const t = parseTap(r.stdout);
  if (t.tests === null || t.fail === null || t.cancelled === null) return { kind: 'infra', why: 'нет полного TAP-итога (обрыв, синтаксическая ошибка или другой репортёр)', tap: t };
  if (t.tests === 0) return { kind: 'infra', why: 'ни одного теста не выполнено', tap: t };
  if (t.cancelled > 0) return { kind: 'infra', why: 'отменённых тестов: ' + t.cancelled, tap: t };
  if (r.status === 0) return t.fail === 0 ? { kind: 'not_caught', why: 'все тесты прошли', tap: t } : { kind: 'infra', why: 'код 0 при упавших тестах', tap: t };
  if (t.fail === 0 || t.failed.length === 0) return { kind: 'infra', why: 'ненулевой код без упавшего теста (авария, а не падение проверки)', tap: t };
  if (t.failed.every(n => /\.js$/.test(n))) return { kind: 'infra', why: 'упал сам файл, а не проверка (синтаксическая ошибка/сбой загрузки): ' + t.failed[0], tap: t };
  if (expect && !t.failed.some(n => expect.test(n))) return { kind: 'unexpected', why: 'упали другие тесты: ' + t.failed.slice(0, 3).join(' | '), tap: t };
  return { kind: 'caught', why: 'упало тестов: ' + t.fail, tap: t };
}
module.exports = { parseTap, verdict };
