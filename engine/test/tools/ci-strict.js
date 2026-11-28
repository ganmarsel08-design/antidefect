#!/usr/bin/env node
// Этап 8: строгая проверка итогов TAP-вывода `node --test` и состава файлов для jobs CI. Только синтетические данные.
// Использование:
//   node ci-strict.js tap [--min-tests N] [--exit-code C] < лог.tap
//   node ci-strict.js files <каталог-test> [--list-current]   (точный состав: три утверждённых замороженных файла)
// Код выхода 0 — всё строго; 1 — нарушение (с пояснением); 2 — ошибка вызова.
const fs = require('fs');
const path = require('path');
const FROZEN = ['stage7-case.test.js', 'stage7-extract.test.js', 'stage7-review.test.js'];
const COUNTERS = ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'];

function checkTap(text, opts = {}) {
  const errs = [];
  const c = {};
  for (const k of COUNTERS) {
    const m = [...text.matchAll(new RegExp('^# ' + k + ' (\\d+)\\s*$', 'gm'))];
    if (m.length !== 1) { errs.push(`итог «# ${k}» найден ${m.length} раз(а), нужен ровно один`); continue; }
    c[k] = Number(m[0][1]);
  }
  if (!errs.length) {
    if (!(c.tests > 0)) errs.push('пустой набор: tests=0');
    if (c.tests < (opts.minTests || 1)) errs.push(`tests=${c.tests} < минимума ${opts.minTests}`);
    for (const k of ['fail', 'cancelled', 'skipped', 'todo']) if (c[k] !== 0) errs.push(`${k}=${c[k]}, нужен 0`);
    if (c.pass !== c.tests) errs.push(`pass=${c.pass} ≠ tests=${c.tests}`);
  }
  // независимая проверка по строкам отдельных тестов (не только по итогам)
  const lines = text.split('\n');
  const skipLine = lines.find(l => /^\s*(not )?ok \d+ .*# (SKIP|TODO)\b/i.test(l));
  if (skipLine) errs.push('строка теста с SKIP/TODO: ' + skipLine.trim().slice(0, 120));
  if (opts.exitCode !== undefined && opts.exitCode !== 0) errs.push(`код выхода процесса тестов ${opts.exitCode}, нужен 0`);
  return { ok: errs.length === 0, errs, counters: c };
}

function checkFiles(dir) {
  const errs = [];
  const all = fs.readdirSync(dir).filter(f => f.endsWith('.test.js')).sort();
  for (const f of FROZEN) if (!all.includes(f)) errs.push('нет утверждённого замороженного файла ' + f);
  const current = all.filter(f => !FROZEN.includes(f));
  const stage7 = all.filter(f => /^stage7-/.test(f) && !FROZEN.includes(f));
  // стадия-7 файлы вне списка (gold, docx) НЕ исключаются: исключения ровно три
  if (!current.length) errs.push('текущий набор пуст');
  return { ok: errs.length === 0, errs, current, frozen: FROZEN.filter(f => all.includes(f)), stage7Kept: stage7 };
}

module.exports = { checkTap, checkFiles, FROZEN };

if (require.main === module) {
  const [cmd, ...rest] = process.argv.slice(2);
  const arg = n => { const i = rest.indexOf(n); return i < 0 ? undefined : rest[i + 1]; };
  let r;
  if (cmd === 'tap') {
    const text = fs.readFileSync(0, 'utf8');
    r = checkTap(text, { minTests: arg('--min-tests') ? Number(arg('--min-tests')) : undefined, exitCode: arg('--exit-code') !== undefined ? Number(arg('--exit-code')) : undefined });
    console.log(r.ok ? `СТРОГО: tests=${r.counters.tests} pass=${r.counters.pass}, fail=skipped=cancelled=todo=0` : 'НЕ СТРОГО:\n- ' + r.errs.join('\n- '));
  } else if (cmd === 'files') {
    r = checkFiles(rest[0] || 'engine/test');
    if (rest.includes('--list-current') && r.ok) { console.log(r.current.map(f => path.join(rest[0] || 'engine/test', f)).join(' ')); }
    else console.error(r.ok ? `файлы: текущих ${r.current.length}, замороженных исключено ровно ${r.frozen.length}` : 'НЕ СТРОГО:\n- ' + r.errs.join('\n- '));
  } else { console.error('использование: tap | files'); process.exit(2); }
  process.exit(r.ok ? 0 : 1);
}
