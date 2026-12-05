// Этап 8, S8-4 — строгая проверка запуска замороженного оригинала этапа 7 для карты 18→18 (ревью к ddf5bbe, остаток B20-01).
// Принимается только завершённый TAP: процесс завершился сам с кодом 1, есть версия/план/итоги, нет skip/todo/cancel,
// все упавшие записи — тесты, упавшие по утверждению (ERR_ASSERTION, testCodeFailure), и они сопоставлены со строками карты
// ВЗАИМНО-ОДНОЗНАЧНО (каждая строка карты — ровно одно падение, каждое падение — ровно одна строка).
'use strict';
const { parseTap, tapProblems } = require('./mutation-verdict');
// ожидаемая причина падения оригинала: либо проваленное утверждение, либо отказ движка 0.8 «время записи — подтвердите явно» (S8-4)
const S84_REASON = /^confirm: у (сведения \S+|списка \S+) (время записи|время записи врача|время записи \/ неизвестного типа)/;
const reasonOk = e => e.failureType === 'testCodeFailure' && (e.code === 'ERR_ASSERTION' || (e.code === 'ERR_TEST_FAILURE' && S84_REASON.test(e.error || '')));
// r — результат spawnSync; rows — строки карты этого файла ({n, src:[файл, часть названия]}); expectFail — сколько падений ждём
function checkSource(r, rows, expectFail) {
  const bad = [];
  if (!r) return ['нет результата процесса'];
  if (r.error) bad.push('ошибка запуска/таймаут: ' + r.error.message);
  if (r.signal) bad.push('процесс прерван сигналом ' + r.signal);
  if (r.status !== 1) bad.push('код выхода ' + r.status + ', ожидался 1 (оригинал при контракте 0.8 обязан падать)');
  const t = parseTap(r.stdout);
  bad.push(...tapProblems(t));
  if (bad.length) return bad;
  const fails = t.failedEntries;
  if (fails.length !== expectFail) bad.push(`упавших записей ${fails.length}, ожидалось ${expectFail}`);
  for (const e of fails) {
    if (e.type === 'suite') bad.push('упала группа, а не тест: ' + e.name);
    else if (!reasonOk(e)) bad.push(`«${e.name}» упал по другой причине (${e.failureType}/${e.code}: ${String(e.error).slice(0, 80)})`);
  }
  const names = fails.map(e => e.name);
  const dup = names.filter((n, i) => names.indexOf(n) !== i); if (dup.length) bad.push('повторяющиеся упавшие тесты: ' + [...new Set(dup)].join(' | '));
  for (const row of rows) {
    const hit = names.filter(n => n.includes(row.src[1]));
    if (hit.length !== 1) bad.push(`строка карты ${row.n}: падений по ней ${hit.length}, ожидалось ровно 1`);
  }
  for (const n of names) {
    const hit = rows.filter(row => n.includes(row.src[1]));
    if (hit.length !== 1) bad.push(`упавший тест «${n}»: строк карты ${hit.length}, ожидалась ровно 1`);
  }
  if (new Set(rows.map(x => x.n)).size !== rows.length) bad.push('в карте повторяются номера строк');
  return bad;
}
module.exports = { checkSource, S84_REASON };
