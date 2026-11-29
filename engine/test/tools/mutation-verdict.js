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
  const nxt = {}; // ожидаемый номер следующей записи на каждом уровне (сбрасывается планом уровня)
  const cnt = {}; // число записей на каждом уровне вложенности с последнего плана этого уровня
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^TAP version 13\s*$/.test(l)) { version = true; continue; }
    if (/^\s*Bail out!/i.test(l)) { problems.push('Bail out! (аварийная остановка): ' + l.trim()); continue; }
    let m = /^( *)(not ok|ok) (\d+) - (.*?)(?: # (SKIP|TODO)\b.*)?\s*$/.exec(l);
    if (m) {
      cur = { depth: m[1].length, ok: m[2] === 'ok', n: +m[3], name: m[4], directive: m[5] || null, type: null, code: null, failureType: null, error: null };
      if (cur.depth === 0 && plan !== null) problems.push('запись верхнего уровня после плана «1..' + plan + '»');
      if (m[3] !== undefined && cur.n !== (nxt[cur.depth] || 1)) problems.push(`номера записей уровня ${cur.depth} не подряд: ожидалось ${nxt[cur.depth] || 1}, получено ${cur.n}`);
      nxt[cur.depth] = cur.n + 1;
      entries.push(cur); cnt[cur.depth] = (cnt[cur.depth] || 0) + 1; continue;
    }
    m = /^( *)1\.\.(\d+)\s*$/.exec(l);
    if (m) {
      const d = m[1].length, n = +m[2];
      if ((cnt[d] || 0) !== n) problems.push(`план ${d ? 'вложенной группы' : 'верхнего уровня'} 1..${n}, а записей на уровне ${cnt[d] || 0}`);
      nxt[d] = 1; for (const k of Object.keys(nxt)) if (+k > d) nxt[k] = 1;
      cnt[d] = 0; for (const k of Object.keys(cnt)) if (+k > d) { if (cnt[k]) problems.push('записи вложенного уровня без плана'); cnt[k] = 0; }
      if (d === 0) plan = plan === null ? n : (problems.push('два плана верхнего уровня'), plan);
      continue;
    }
    if (cur && /^ +(type|code|failureType|error): /.test(l)) {
      const k = /^ +(\w+): (.*)$/.exec(l);
      if (k && l.search(/\S/) === cur.depth + 2) cur[k[1]] = /^[|>][-+]?$/.test(k[2].trim()) ? (lines[i + 1] || '').trim() : unq(k[2]);
    }
  }
  const sum = {};
  for (const k of SUMMARY) {
    const all = [...out.matchAll(new RegExp('^# ' + k + ' (\\d+)\\s*$', 'gm'))].map(x => +x[1]);
    if (all.length > 1) problems.push(`повторный итог «# ${k}» (${all.length} раза)`);
    sum[k] = all.length ? all[0] : null;
  }
  for (const k of Object.keys(cnt)) if (+k > 0 && cnt[k]) problems.push('записи вложенного уровня без плана (обрыв группы)');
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
  // разрешённые пропуски — точный список названий (не число): замена одного пропуска другим — нарушение
  const allowSkip = opts && Array.isArray(opts.allowSkipped) ? opts.allowSkipped : [];
  const skipNames = t.entries.filter(e => e.directive === 'SKIP').map(e => e.name);
  if (JSON.stringify(skipNames.slice().sort()) !== JSON.stringify(allowSkip.slice().sort())) p.push('пропущенные тесты не совпадают с разрешёнными: [' + skipNames.join(' | ') + '] против [' + allowSkip.join(' | ') + ']');
  if (t.todo > 0 || t.entries.some(e => e.directive === 'TODO')) p.push('есть тесты todo');
  // итоги обязаны точно совпасть с фактически разобранными записями-листьями (не группами)
  const leaves = t.entries.filter(e => e.type !== 'suite');
  const exp = { tests: leaves.length, pass: leaves.filter(e => e.ok && !e.directive).length, fail: leaves.filter(e => !e.ok).length,
    skipped: leaves.filter(e => e.directive === 'SKIP').length, todo: leaves.filter(e => e.directive === 'TODO').length };
  for (const k of Object.keys(exp)) if (t[k] !== exp[k]) p.push(`«# ${k} ${t[k]}» не совпадает с разобранными записями (${exp[k]})`);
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
