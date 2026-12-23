// Этап 8 — точная проверка журнала браузерного сценария: итоговая строка «<префикс>: N/N», все шаги ok, точный список и порядок шагов,
// без дублей; код выхода сценария передаётся отдельно. Используется для 51/51 этапа 7 на 13a21b3 и для аналога этапа 8 на текущей программе.
// Запуск: node ui-steps-check.js --log файл --expected json --path a.b.c --summary "этап 8, эксперт в браузере" [--exit-code N]
'use strict';
const fs = require('fs');
function check(out, steps, summary, exitCode) {
  const bad = [];
  const lines = out.split('\n').filter(l => /^(ok {3}|FAIL )/.test(l)).map(l => ({ ok: l.startsWith('ok'), name: l.slice(5).replace(/\s+$/, '') }));
  const names = lines.map(x => x.name);
  if (exitCode !== undefined && Number(exitCode) !== 0) bad.push('код выхода сценария ' + exitCode + ', ожидался 0');
  const esc = summary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp('^' + esc + ': (\\d+)/(\\d+)\\s*$', 'm').exec(out);
  if (!m) bad.push('нет итоговой строки «' + summary + ': N/M» — прогон неполный');
  else {
    if (m[1] !== m[2]) bad.push(`итог ${m[1]}/${m[2]}: не все шаги пройдены`);
    if (+m[2] !== steps.length) bad.push(`в итоге ${m[2]} шагов, ожидалось ${steps.length}`);
    if (lines.length !== +m[2]) bad.push(`строк шагов ${lines.length}, а в итоге ${m[2]}`);
  }
  for (const l of lines) if (!l.ok) bad.push('упал шаг: ' + l.name);
  const dup = names.filter((n, i) => names.indexOf(n) !== i); if (dup.length) bad.push('повторяющиеся шаги: ' + JSON.stringify([...new Set(dup)]));
  if (JSON.stringify(names) !== JSON.stringify(steps)) {
    const miss = steps.filter(n => !names.includes(n)), extra = names.filter(n => !steps.includes(n));
    bad.push(`набор/порядок шагов отличается от записанного (нет: ${JSON.stringify(miss)}; лишние: ${JSON.stringify(extra)}${!miss.length && !extra.length ? '; другой порядок' : ''})`);
  }
  return bad;
}
module.exports = { check };
if (require.main === module) {
  const a = process.argv.slice(2), get = k => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : undefined; };
  let o = JSON.parse(fs.readFileSync(get('expected'), 'utf8')); for (const k of get('path').split('.')) o = o[k];
  const bad = check(fs.readFileSync(get('log'), 'utf8'), o, get('summary'), get('exit-code'));
  if (bad.length) { console.error('ПРОВЕРКА ЖУРНАЛА СЦЕНАРИЯ НЕ ПРОЙДЕНА:\n- ' + bad.join('\n- ')); process.exit(1); }
  console.log(`журнал сценария: ${o.length} шагов, все ok, список и порядок совпадают с записанным`);
}
