// Этап 8: неизменённый набор тестов этапа 7 как КОНТРОЛЬ.
// Запускает тесты этапа 7 как есть и проверяет, что упали ровно ожидаемые тесты с ожидаемыми сообщениями
// (fixtures/stage8/stage7-control-expected.json), и честно печатает итог «N из 249 значений».
// Запуск: node engine/test/tools/stage7-control.js [--ui]   (--ui: также браузерный сценарий этапа 7)
// Только синтетические данные.
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const EXP = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine/test/fixtures/stage8/stage7-control-expected.json'), 'utf8'));
const X = require(path.join(ROOT, 'engine/extract/extract.js'));
const EX = JSON.parse(fs.readFileSync(path.join(ROOT, 'engine/test/fixtures/stage7/stage7-extraction-gold.json'), 'utf8'));
let bad = [];

const UI_ONLY = process.argv.includes('--ui-only');
// Подмена браузерного сценария — только в самопроверке контроля (флаг --self-test и файл во временной папке).
// В штатном прогоне переменная STAGE7_UI_SCRIPT запрещена: контроль падает (ревью ChatGPT к 6a405f5).
const SELF_TEST = process.argv.includes('--self-test');

// Поэлементное сравнение значения этапа 7 с кандидатом (ревью ChatGPT к 6a405f5: длины timeline недостаточно).
// Возвращает null при совпадении или строку-причину.
// Фрагмент кандидата доказывает цитату эталона, только если он привязан к тексту (ревью ChatGPT к 1b6cbb7):
// целые start/end, 0 <= start < end <= длина текста, text.slice(start, end) === fragment.text; строка без позиций не принимается.
function validFragment(f, text) {
  return !!f && typeof f === 'object' && typeof f.text === 'string' && f.text.length > 0 &&
    Number.isInteger(f.start) && Number.isInteger(f.end) && f.start >= 0 && f.start < f.end && f.end <= text.length &&
    text.slice(f.start, f.end) === f.text;
}
function occurrences(g, text) { const r = []; if (!g) return r; let i = -1; while ((i = text.indexOf(g, i + 1)) >= 0) r.push([i, i + g.length]); return r; }
// Уровень этапа 7 (как в stage7-extract.test.js): какое-либо вхождение цитаты перекрывается привязанным фрагментом.
function quoteOverlapped(g, frs, text) {
  if (typeof g !== 'string' || !g) return false;
  const ok = frs.filter(f => validFragment(f, text));
  return occurrences(g, text).some(([a, b]) => ok.some(f => f.start < b && a < f.end));
}
// Строгий уровень: привязанные фрагменты покрывают ВСЁ вхождение цитаты без разрывов (а не её произвольную подстроку).
function quoteCovered(g, frs, text) {
  if (typeof g !== 'string' || !g) return false;
  const ok = frs.filter(f => validFragment(f, text));
  return occurrences(g, text).some(([a, b]) => {
    const ins = ok.filter(f => f.start < b && a < f.end).sort((x, y) => x.start - y.start); let p = a;
    for (const f of ins) { if (f.start > p) return false; p = Math.max(p, f.end); }
    return p >= b;
  });
}
function goldQuotes(it) { return it.timeline ? it.timeline.map(e => e.q) : (it.fragments || []); }
function candFragments(it, c) { return it.timeline ? (c.timeline || []).map(e => e.fragment) : (c.fragments || []); }
function compareItem(it, c, text) {
  if (!c) return 'нет кандидата';
  if (typeof text !== 'string') return 'нет исходного текста';
  const frs = candFragments(it, c);
  for (const f of frs) if (!validFragment(f, text)) return `фрагмент без валидной привязки к тексту: ${JSON.stringify(f)}`;
  if (it.timeline) {
    const ct = c.timeline || [];
    if (ct.length !== it.timeline.length) return `timeline: длина ${ct.length}, ожидалась ${it.timeline.length}`;
    for (let i = 0; i < it.timeline.length; i++) {
      const e = it.timeline[i], k = ct[i];
      if (JSON.stringify(k.v) !== JSON.stringify(e.v)) return `timeline[${i}]: значение ${JSON.stringify(k.v)}, ожидалось ${JSON.stringify(e.v)}`;
      if ((k.at || null) !== (e.at || null)) return `timeline[${i}]: время ${k.at || null}, ожидалось ${e.at || null}`;
      const ed = e.at ? e.at.slice(0, 10) : (e.date || null);
      if ((k.date || null) !== ed) return `timeline[${i}]: дата ${k.date || null}, ожидалась ${ed}`;
      if (!quoteOverlapped(e.q, [k.fragment], text)) return `timeline[${i}]: фрагмент «${k.fragment && k.fragment.text}» не привязан к цитате «${e.q}»`;
    }
    return null;
  }
  if (JSON.stringify(c.value) !== JSON.stringify(it.value)) return `значение ${JSON.stringify(c.value)}, ожидалось ${JSON.stringify(it.value)}`;
  const gq = goldQuotes(it);
  if (!gq.length) return 'в эталоне нет цитаты';
  for (const g of gq) if (!quoteOverlapped(g, frs, text)) return `цитата «${g}» не привязана ни к одному фрагменту кандидата`;
  return null;
}
// Строгая проверка цитаты целиком — отдельный диагностический уровень (этап 7 требовал только перекрытия).
function strictQuote(it, c, text) {
  if (!c) return 'нет кандидата';
  const frs = it.timeline ? (c.timeline || []).map(e => e.fragment) : (c.fragments || []);
  const bad = goldQuotes(it).filter(g => !quoteCovered(g, frs, text));
  return bad.length ? `цитата не покрыта целиком: ${JSON.stringify(bad)} ← ${JSON.stringify(frs.filter(Boolean).map(f => f.text))}` : null;
}
// Разбор одного прогона файла тестов этапа 7 (вынесено для негативных тестов самого контроля).
function checkJsRun(rel, r, bad) {
  // авария процесса не должна выглядеть как «ожидаемые падения» (ревью ChatGPT к e690664)
  if (r.error) { bad.push(`${rel}: процесс не запустился или прерван: ${r.error.message}`); return; }
  if (r.signal) { bad.push(`${rel}: процесс завершён сигналом ${r.signal}`); return; }
  const out = (r.stdout || '') + (r.stderr || ''); const lines = out.split('\n');
  const num = k => { const m = new RegExp('^# ' + k + ' (\\d+)$', 'm').exec(out); return m ? +m[1] : null; };
  const nT = num('tests'), nP = num('pass'), nF = num('fail'), nC = num('cancelled'), nS = num('skipped'), nTd = num('todo');
  const expCount = (EXP.expected_test_counts || {})[rel];
  if (nT === null || nP === null || nF === null) bad.push(`${rel}: нет итоговых счётчиков TAP — прогон неполный`);
  else {
    if (nT === 0) bad.push(`${rel}: выполнено 0 тестов`);
    if (nP + nF !== nT || nC || nS || nTd) bad.push(`${rel}: счётчики не сходятся (tests ${nT}, pass ${nP}, fail ${nF}, cancelled ${nC}, skipped ${nS}, todo ${nTd})`);
    if (expCount === undefined) bad.push(`${rel}: число тестов не записано в ожидаемом списке`);
    else if (nT !== expCount) bad.push(`${rel}: выполнено ${nT} тестов, ожидалось ${expCount}`);
  }
  // Точный код выхода (ревью ChatGPT к 1b6cbb7): 0 — без падений, 1 — при падениях; иное — авария даже при корректном TAP.
  if (nF === 0 && r.status !== 0) bad.push(`${rel}: код выхода ${r.status} без упавших тестов — авария`);
  if (nF > 0 && r.status !== 1) bad.push(`${rel}: код выхода ${r.status} при упавших тестах, ожидался 1`);
  const failed = [];
  for (let i = 0; i < lines.length; i++) { const m = /^not ok \d+ - (.*)$/.exec(lines[i]); if (m) { let j = i + 1, body = ''; while (j < lines.length && !/^(?:not )?ok \d+ - /.test(lines[j])) body += lines[j++] + '\n'; failed.push({ name: m[1].trim(), body }); } }
  const exp = EXP.expected_failing_tests.filter(t => t.file === rel);
  const pass = (out.match(/^ok \d+ - /mg) || []).length;
  if (nF !== null && failed.length !== nF) bad.push(`${rel}: разобрано падений ${failed.length}, по счётчику ${nF}`);
  if (nP !== null && pass !== nP) bad.push(`${rel}: разобрано успешных ${pass}, по счётчику ${nP}`);
  console.log(`${rel}: прошло ${pass}, упало ${failed.length} (ожидаемо ${exp.length})`);
  for (const f of failed) {
    const e = exp.find(t => t.name === f.name);
    if (!e) { bad.push(`${rel}: неожиданно упал «${f.name}»`); return; }
    for (const s of e.must_include) if (!f.body.includes(s)) bad.push(`${rel}: «${f.name}» упал по другой причине (нет «${s}»)`);
    console.log(`  ожидаемая несовместимость ${e.ids.join(', ')}: ${f.name}`);
  }
  for (const e of exp) { const k = failed.filter(f => f.name === e.name).length; if (k > 1) bad.push(`${rel}: «${e.name}» упал ${k} раз — повтор`); }
  for (const e of exp) if (!failed.some(f => f.name === e.name)) bad.push(`${rel}: ожидалось падение «${e.name}», а тест прошёл — обновите список несовместимостей`);
}
if (require.main !== module) { module.exports = { compareItem, strictQuote, validFragment, quoteOverlapped, quoteCovered, checkJsRun }; return; }
// 1) счёт значений: значение, поэлементно timeline (значение, время, дата, привязанный фрагмент); источник — привязанный к тексту фрагмент, перекрывающий цитату эталона (уровень этапа 7) и отдельно — строгое покрытие цитаты целиком
let total = 0, matched = 0; const missing = [], narrowed = [];
for (const h of UI_ONLY ? [] : EX.histories) {
  const got = new Map(X.extract(h.text, { tz: EX.facility_utc_offset_default }).candidates.map(c => [c.field, c]));
  for (const it of h.items) {
    total++; const c = got.get(it.field);
    const why = compareItem(it, c, h.text);
    if (!why) { matched++; const sq = strictQuote(it, c, h.text); if (sq) narrowed.push(h.id + ' ' + it.field); }
    else { missing.push(h.id + ' ' + it.field); console.log(`  расхождение ${h.id} ${it.field}: ${why}`); }
  }
}
if (!UI_ONLY) console.log(`этап 7 (неизменённый контроль): значения ${matched} из ${total}`);
if (!UI_ONLY && (total !== EXP.values.total || matched !== EXP.values.expected_matched)) bad.push(`ожидалось ${EXP.values.expected_matched} из ${EXP.values.total}`);
if (!UI_ONLY) {
  // Строгий уровень цитат: список совпавших значений, источник которых уже цитаты эталона, записан точно; любое изменение — падение.
  const expN = (EXP.strict_quote || {}).narrowed;
  console.log(`строгий уровень цитат: покрыто целиком ${matched - narrowed.length} из ${matched} совпавших; источник уже цитаты — ${narrowed.length}`);
  if (!Array.isArray(expN)) bad.push('строгий уровень цитат: список не записан в ожидаемом');
  else if (JSON.stringify(narrowed.slice().sort()) !== JSON.stringify(expN.slice().sort())) bad.push('строгий уровень цитат изменился: ' + JSON.stringify({ стало: narrowed.filter(x => !expN.includes(x)), исчезло: expN.filter(x => !narrowed.includes(x)) }));
}
const expMissing = EXP.incompatibilities.filter(x => x.history).map(x => x.history + ' ' + x.field).sort();
if (!UI_ONLY && JSON.stringify(missing.sort()) !== JSON.stringify(expMissing)) bad.push('не совпали значения: ' + JSON.stringify(missing));

// 2) тесты этапа 7 как есть
const files = [...new Set(EXP.expected_failing_tests.map(t => t.file))];
for (const f of fs.readdirSync(path.join(ROOT, 'engine/test')).filter(n => /^stage7-.*\.test\.js$/.test(n))) {
  const rel = 'engine/test/' + f; if (!files.includes(rel)) files.push(rel);
}
for (const rel of UI_ONLY ? [] : files) {
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', rel], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  checkJsRun(rel, r, bad);
}

// 3) браузерный сценарий этапа 7 как есть
if (process.argv.includes('--ui') || process.argv.includes('--ui-only')) {
  let uiScript = path.join(ROOT, 'engine/test/ui/expert.scenario.js');
  if (process.env.STAGE7_UI_SCRIPT) {
    const sub = path.resolve(process.env.STAGE7_UI_SCRIPT);
    if (!SELF_TEST) bad.push('UI: подмена сценария (STAGE7_UI_SCRIPT) в штатном прогоне запрещена');
    else if (!sub.startsWith(path.resolve(require('os').tmpdir()) + path.sep)) bad.push('UI: подменный сценарий самопроверки должен лежать во временной папке');
    else { uiScript = sub; console.log('САМОПРОВЕРКА КОНТРОЛЯ: подменный браузерный сценарий — это не штатный прогон'); }
  }
  const r = spawnSync(process.execPath, [uiScript], { cwd: ROOT, encoding: 'utf8', env: process.env, timeout: 600000 });
  const out = (r.stdout || '') + (r.stderr || '');
  const AB = EXP.expected_ui.aborted;
  const stepLines = out.split('\n').filter(l => /^(ok {3}|FAIL )/.test(l)).map(l => ({ ok: l.startsWith('ok'), name: l.slice(5).replace(/\s+$/, '') }));
  const names = stepLines.map(x => x.name);
  const dup = names.filter((n, i) => names.indexOf(n) !== i);
  if (dup.length) bad.push(`UI: повторяющиеся шаги: ${JSON.stringify([...new Set(dup)])}`);
  const sm = /этап 7, браузер: (\d+)\/(\d+)/.exec(out);
  if (r.error || r.signal) bad.push(`UI: процесс прерван (${r.error ? r.error.message : r.signal})`);
  else if (r.status !== (AB ? AB.exit_status : EXP.expected_ui.exit_status)) bad.push(`UI: код выхода ${r.status}, ожидался ${AB ? AB.exit_status : EXP.expected_ui.exit_status}`);
  if (AB) {
    // Записанный «ожидаемый обрыв»: ровно эти шаги, ровно эти падения, ошибка ожидания скачивания, итоговой строки НЕТ.
    // Если сценарий вдруг дойдёт до конца или оборвётся в другом месте — контроль падает и ожидаемое надо пересмотреть осознанно.
    if (sm) bad.push('UI: сценарий дошёл до итоговой строки, а записан обрыв — пересмотрите ожидаемое');
    if (!new RegExp('name: \'' + AB.error_name + '\'').test(out)) bad.push(`UI: нет ошибки ${AB.error_name}`);
    if (!out.includes(AB.error_text)) bad.push(`UI: в ошибке нет «${AB.error_text}»`);
    if (!new RegExp(AB.error_site.replace(/[.]/g, '\\.') + '\\b').test(out)) bad.push(`UI: обрыв не в ${AB.error_site}`);
    if (JSON.stringify(names) !== JSON.stringify(AB.steps)) {
      const miss = AB.steps.filter(n => !names.includes(n)), extra = names.filter(n => !AB.steps.includes(n));
      bad.push(`UI: набор/порядок шагов отличается от записанного обрыва (нет: ${JSON.stringify(miss)}; лишние: ${JSON.stringify(extra)})`);
    }
    const fails = stepLines.filter(x => !x.ok).map(x => x.name);
    for (const f of fails) { const e = AB.failing.find(x => x.step === f); if (!e) bad.push(`UI: неожиданно упал шаг «${f}»`); else console.log(`  ожидаемая несовместимость ${e.ids.join(', ')}: ${f}`); }
    for (const e of AB.failing) { const k = fails.filter(f => f === e.step).length; if (k !== 1) bad.push(`UI: шаг «${e.step}» должен упасть ровно один раз, упал ${k}`); }
    console.log(`  ожидаемый обрыв UI этапа 7: ${stepLines.length} шагов, из них упало ${fails.length}, ${AB.error_name} на ${AB.error_site}`);
  } else {
    if (!sm) bad.push('UI: нет итоговой строки «этап 7, браузер: N/M» — прогон неполный');
    else if (+sm[1] !== EXP.expected_ui.passed || +sm[2] !== EXP.expected_ui.total) bad.push(`UI: ${sm[1]}/${sm[2]}, ожидалось ${EXP.expected_ui.passed}/${EXP.expected_ui.total}`); console.log(out.split('\n').filter(l => /браузер:/.test(l)).join('\n'));
    // Точный набор, порядок и кратность шагов (ревью ChatGPT к 1b6cbb7): сводка N/M сама по себе не доказывает M уникальных шагов.
    const expSteps = EXP.expected_ui.steps || [];
    if (sm && stepLines.length !== +sm[2]) bad.push(`UI: строк шагов ${stepLines.length}, а в сводке ${sm[2]}`);
    if (sm && stepLines.filter(x => x.ok).length !== +sm[1]) bad.push(`UI: успешных строк ${stepLines.filter(x => x.ok).length}, а в сводке ${sm[1]}`);
    if (!expSteps.length) bad.push('UI: точный список шагов не записан в ожидаемом');
    else if (JSON.stringify(names) !== JSON.stringify(expSteps)) {
      const miss = expSteps.filter(n => !names.includes(n)), extra = names.filter(n => !expSteps.includes(n));
      bad.push(`UI: набор/порядок шагов отличается от записанного (нет: ${JSON.stringify(miss)}; лишние: ${JSON.stringify(extra)})`);
    }
    const fails = stepLines.filter(x => !x.ok).map(x => x.name);
    for (const f of fails) { const e = EXP.expected_failing_ui_steps.find(s => f === s.step); if (!e) bad.push(`UI: неожиданно упал шаг «${f}»`); else console.log(`  ожидаемая несовместимость ${e.ids.join(', ')}: ${f}`); }
    for (const e of EXP.expected_failing_ui_steps) { const k = fails.filter(f => f === e.step).length; if (k !== 1) bad.push(`UI: шаг «${e.step}» должен упасть ровно один раз, упал ${k}`); }
  }
}

if (bad.length) { console.error('КОНТРОЛЬ ЭТАПА 7 НЕ ПРОЙДЕН:\n- ' + bad.join('\n- ')); process.exit(1); }
console.log(`контроль этапа 7: отличия ровно ожидаемые (${EXP.incompatibilities.map(x => x.id).join(', ')}); прочие тесты этапа 7 проходят без изменений`);
