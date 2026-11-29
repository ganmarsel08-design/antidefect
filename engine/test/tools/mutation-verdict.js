// Этап 8 — строгий разбор завершённого TAP и классификация прогона тестов (ревью к 233973b, блокер 2; ревью к ddf5bbe).
// «Поймана» = процесс завершился сам (нет error/signal/timeout) с допустимым кодом выхода, TAP завершён (версия, план,
// итоги tests/pass/fail/cancelled/skipped/todo), нет отменённых/пропущенных/todo, номера записей подряд и совпадают с планом,
// состав тестов точный (если задан), упал ожидаемый тест именно по утверждению (ERR_ASSERTION, testCodeFailure).
// Всё остальное — авария инфраструктуры или «упало не то», а не доказательство, что проверка работает.
'use strict';
const SUMMARY = ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'];
const unq = s => { const m = /^'(.*)'$/.exec(s.trim()); return m ? m[1].replace(/''/g, "'") : s.trim(); };
function parseTap(out) {
  out = out || '';
  const lines = out.split('\n');
  const entries = [], problems = [];
  let version = false, plan = null, cur = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^TAP version 13\s*$/.test(l)) { version = true; continue; }
    let m = /^( *)(not ok|ok) (\d+) - (.*?)(?: # (SKIP|TODO)\b.*)?\s*$/.exec(l);
    if (m) {
      cur = { depth: m[1].length, ok: m[2] === 'ok', n: +m[3], name: m[4], directive: m[5] || null, type: null, code: null, failureType: null, error: null };
      entries.push(cur); continue;
    }
    m = /^1\.\.(\d+)\s*$/.exec(l); if (m) { plan = plan === null ? +m[1] : (problems.push('два плана верхнего уровня'), plan); continue; }
    if (cur && /^ +(type|code|failureType|error): /.test(l)) {
      const k = /^ +(\w+): (.*)$/.exec(l);
      if (k && l.search(/\S/) === cur.depth + 2) cur[k[1]] = /^[|>][-+]?$/.test(k[2].trim()) ? (lines[i + 1] || '').trim() : unq(k[2]);
    }
  }
  const sum = {};
  for (const k of SUMMARY) { const mm = new RegExp('^# ' + k + ' (\\d+)\\s*$', 'm').exec(out); sum[k] = mm ? +mm[1] : null; }
  const top = entries.filter(e => e.depth === 0);
  const failedEntries = entries.filter(e => !e.ok);
  return Object.assign({ version, plan, entries, top, problems, failedEntries, failed: failedEntries.map(e => e.name) }, sum);
}
// проверка завершённости и согласованности TAP (общая для мутаций и карты S8-4); возвращает список нарушений
function tapProblems(t, opts) {
  const p = [...t.problems];
  if (!t.version) p.push('нет строки «TAP version 13»');
  if (t.plan === null) p.push('нет плана верхнего уровня «1..N» (обрыв вывода)');
  for (const k of SUMMARY) if (t[k] === null) p.push('нет итога «# ' + k + '»');
  if (p.length) return p;
  if (t.plan !== t.top.length) p.push(`план 1..${t.plan}, а записей верхнего уровня ${t.top.length}`);
  t.top.forEach((e, i) => { if (e.n !== i + 1) p.push('номера записей не подряд: ожидалось ' + (i + 1) + ', получено ' + e.n); });
  if (t.tests === 0) p.push('ни одного теста не выполнено');
  if (t.cancelled > 0) p.push('отменённых тестов: ' + t.cancelled);
  // пропуски допустимы только если их ровно столько, сколько разрешено явно (в полном наборе есть штатные пропуски; в мутантном прогоне их число обязано совпасть с исходным)
  const allowSkip = opts && typeof opts.allowSkipped === 'number' ? opts.allowSkipped : 0;
  const skipEntries = t.entries.filter(e => e.directive === 'SKIP').length;
  if (t.skipped !== allowSkip || skipEntries > allowSkip) p.push(`пропущенных тестов ${t.skipped} (записей SKIP ${skipEntries}), разрешено ${allowSkip}`);
  if (t.todo > 0 || t.entries.some(e => e.directive === 'TODO')) p.push('есть тесты todo');
  if (t.pass + t.fail + t.cancelled + t.skipped + t.todo < t.top.length) p.push('итоги не покрывают записи верхнего уровня');
  if (t.fail !== t.failedEntries.filter(e => e.type !== 'suite').length && t.fail !== t.failedEntries.length) p.push(`«# fail ${t.fail}» не совпадает с числом упавших записей ${t.failedEntries.length}`);
  return p;
}
function leafNames(t) { return t.entries.filter(e => e.type !== 'suite').map(e => e.name); }
// r — результат spawnSync (с encoding); expect — необязательный RegExp названия падающего теста;
// opts: { names: точный состав названий тестов (каждое ровно один раз), code: ожидаемый код ошибки (по умолчанию ERR_ASSERTION) }
function verdict(r, expect, opts) {
  opts = opts || {};
  if (!r) return { kind: 'infra', why: 'нет результата процесса' };
  if (r.error) return { kind: 'infra', why: 'ошибка запуска/таймаут: ' + r.error.message };
  if (r.signal) return { kind: 'infra', why: 'процесс прерван сигналом ' + r.signal };
  if (r.status === null || r.status === undefined) return { kind: 'infra', why: 'нет кода выхода' };
  const t = parseTap(r.stdout);
  const pr = tapProblems(t, opts);
  if (pr.length) return { kind: 'infra', why: 'TAP не завершён/нарушен: ' + pr.join('; '), tap: t };
  if (opts.sameNames) { // многомножество названий должно совпасть с исходным прогоном (допускает штатные повторы названий)
    const a = leafNames(t).slice().sort(), b = opts.sameNames.slice().sort();
    if (JSON.stringify(a) !== JSON.stringify(b)) return { kind: 'infra', why: `состав тестов отличается от исходного прогона (${a.length} против ${b.length})`, tap: t };
  }
  if (opts.names) {
    const have = leafNames(t);
    const miss = opts.names.filter(n => !have.includes(n));
    const dup = have.filter((n, i) => have.indexOf(n) !== i);
    if (miss.length) return { kind: 'infra', why: 'нет ожидаемых тестов: ' + miss.slice(0, 3).join(' | '), tap: t };
    if (dup.length) return { kind: 'infra', why: 'повторяющиеся тесты: ' + [...new Set(dup)].slice(0, 3).join(' | '), tap: t };
    const extra = have.filter(n => !opts.names.includes(n));
    if (extra.length) return { kind: 'infra', why: 'лишние тесты: ' + extra.slice(0, 3).join(' | '), tap: t };
  }
  if (r.status === 0) return t.fail === 0 ? { kind: 'not_caught', why: 'все тесты прошли', tap: t } : { kind: 'infra', why: 'код 0 при упавших тестах', tap: t };
  if (r.status !== 1) return { kind: 'infra', why: 'недопустимый код выхода ' + r.status + ' (ожидался 1)', tap: t };
  if (t.fail === 0 || t.failed.length === 0) return { kind: 'infra', why: 'ненулевой код без упавшего теста (авария, а не падение проверки)', tap: t };
  if (t.failedEntries.every(e => /\.js$/.test(e.name))) return { kind: 'infra', why: 'упал сам файл, а не проверка (синтаксическая ошибка/сбой загрузки): ' + t.failed[0], tap: t };
  const code = opts.code || 'ERR_ASSERTION';
  const leaves = t.failedEntries.filter(e => e.type !== 'suite' && !/\.js$/.test(e.name));
  const hit = expect ? leaves.filter(e => expect.test(e.name)) : leaves;
  if (!hit.length) return { kind: 'unexpected', why: 'упали другие тесты: ' + t.failed.slice(0, 3).join(' | '), tap: t };
  if (!hit.some(e => e.code === code && e.failureType === 'testCodeFailure')) return { kind: 'unexpected', why: 'ожидаемый тест упал не по утверждению (' + code + '), а по: ' + hit.map(e => e.failureType + '/' + e.code).join(', '), tap: t };
  return { kind: 'caught', why: 'упало тестов: ' + t.fail, tap: t };
}
module.exports = { parseTap, tapProblems, leafNames, verdict };
