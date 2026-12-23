/*
 * Устойчивость к оформлению: одна и та же карта без дефектов переписывается разными принятыми способами
 * (вид заголовков, даты, время, разделители, порядок разделов). Содержание не меняется, поэтому замечаний появиться не должно;
 * у карты с дефектом замечание не должно пропасть. Только вымышленные карты.
 *   node engine/test/tools/defects-forms.js [--verbose] [папка ...]
 */
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../../defects/index.js'), M = require('../../defects/model.js'), T = require('../../defects/text.js');
const FIX = path.join(__dirname, '../fixtures/defects'), p2 = n => String(n).padStart(2, '0');
const GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
/** Замена найденных участков справа налево. */
const patch = (t, l) => { for (const [s, e, x] of [...l].sort((a, b) => b[0] - a[0])) t = t.slice(0, s) + x + t.slice(e); return t; };
/** Строки-заголовки: начало записи, которое не начинается с даты. */
const heads = t => { const out = new Map(); for (const r of M.build(t).records) { if (r.type === 'passport' && !r.start) continue; const a = t.lastIndexOf('\n', r.start - 1) + 1, nl = t.indexOf('\n', r.start), e = nl < 0 ? t.length : nl, l = t.slice(a, e); if (/^\s*[\d|]/.test(l) || l.trim().length > 110) continue; out.set(a, [a, e, l.trim()]); } return [...out.values()]; };
const head = f => t => patch(t, heads(t).map(([a, e, l], i) => [a, e, f(l, i + 1)]));
const dates = f => t => patch(t, T.findDates(t).filter(d => d.valid && !d.partial && /^\d{1,2}[./]\d{1,2}[./]\d{4}$/.test(t.slice(d.start, d.end))).map(d => [d.start, d.end, f(d)]));
const times = f => t => patch(t, T.findTimes(t).filter(x => x.valid && /^\d{1,2}:\d{2}$/.test(t.slice(x.start, x.end))).map(x => [x.start, x.end, f(x)]));
/** Разделы карты: от заголовка до заголовка (датированные записи остаются внутри своего раздела). */
const sections = t => { const h = heads(t).map(x => x[0]).filter(x => x > 0), c = [0, ...h, t.length]; return c.slice(0, -1).map((a, i) => t.slice(a, c[i + 1])); };
const typeOf = s => { const r = M.build(s).records.find(x => x.type !== 'passport'); return r ? r.type : ''; };
const move = (types, where) => t => { const s = sections(t), a = s.filter((x, i) => i && types.includes(typeOf(x))), b = s.filter((x, i) => !i || !types.includes(typeOf(x))), nl = x => x.endsWith('\n') ? x : x + '\n'; return (where === 'top' ? [b[0], ...a, ...b.slice(1)] : [...b, ...a]).map(nl).join(''); };
const FORMS = {
  'заголовок === … ===': head(l => `=== ${l} ===`), 'заголовок --- … ---': head(l => `--- ${l} ---`), 'заголовок «Документ: …»': head(l => 'Документ: ' + l), 'заголовок «Лист N. …»': head((l, i) => `Лист ${i}. ${l}`),
  'заголовок «N. …»': head((l, i) => `${i}. ${l}`), 'заголовок «N) …»': head((l, i) => `${i}) ${l}`), 'заголовок «3.N. …»': head((l, i) => `3.${i}. ${l}`), 'заголовок «Раздел N: …»': head((l, i) => `Раздел ${i}: ${l}`), 'заголовок прописными': head(l => l.toUpperCase()), 'заголовок в скобках': head(l => `[${l}]`), 'заголовок с маркером': head(l => '• ' + l), 'заголовок ## …': head(l => '## ' + l), 'двуязычный заголовок': head(l => l + ' / КҮНІ'),
  'даты ГГГГ-ММ-ДД': dates(d => `${d.y}-${p2(d.m)}-${p2(d.d)}`), 'даты ДД/ММ/ГГГГ': dates(d => `${p2(d.d)}/${p2(d.m)}/${d.y}`), 'даты ДД.ММ.ГГ': dates(d => `${p2(d.d)}.${p2(d.m)}.${p2(d.y % 100)}`), 'даты словами': dates(d => `${d.d} ${GEN[d.m - 1]} ${d.y} г.`), 'даты с «г.»': dates(d => `${p2(d.d)}.${p2(d.m)}.${d.y} г.`),
  'время ЧЧ-ММ': times(x => `${p2(x.h)}-${p2(x.mi)}`), 'время ЧЧ ч ММ мин': times(x => `${p2(x.h)} ч ${p2(x.mi)} мин`), 'время ЧЧ.ММ': times(x => `${p2(x.h)}.${p2(x.mi)}`),
  'без пустых строк': t => t.replace(/\n\s*\n+/g, '\n'), 'двойные пустые строки': t => t.replace(/\n/g, '\n\n'), 'отступы': t => t.replace(/^(?=.)/gm, '    '), 'табуляция после двоеточия': t => t.replace(/: (?=\S)/g, ':\t'), 'десятичная точка': t => t.replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2'),
  'эпикриз в начале': move(['epi', 'deathEpi'], 'top'), 'назначения в конце': move(['orders'], 'end'), 'анализы в конце': move(['labs'], 'end'), 'назначения в начале': move(['orders'], 'top'),
};
// Принятые синонимы и сокращения подписей: содержание то же, слово другое
const SYN = [
  ['жалобы', /(?<!\p{L})Жалобы(?!\p{L})/giu, ['Жал.', 'Предъявляет жалобы', 'Жалобы при поступлении', 'Активные жалобы']],
  ['анамнез заболевания', /(?<!\p{L})(?:Анамнез (?:заболевания|болезни)|An\. morbi)(?!\p{L})/giu, ['История заболевания', 'Ан. заболевания', 'Anamnesis morbi', 'Анамнез настоящего заболевания', 'Из анамнеза']],
  ['анамнез жизни', /(?<!\p{L})(?:Анамнез жизни|An\. vitae)(?!\p{L})/giu, ['Ан. жизни', 'Anamnesis vitae', 'История жизни']],
  ['объективно', /(?<!\p{L})(?:Объективно|Объективный статус|Status praesens|St\. praesens)(?!\p{L})/giu, ['Об-но', 'Объективные данные', 'St. praesens objectivus', 'Данные объективного осмотра', 'Общий статус']],
  ['состояние', /(?<!\p{L})Состояние(?=\s+(?:тяж|крайне|средн|удовл|относ|стаб))/gu, ['Сост.', 'Общее состояние', 'Состояние ребёнка/пациента']],
  ['план обследования', /(?<!\p{L})План обследования(?!\p{L})/giu, ['План диагностических мероприятий', 'Пл. обследования', 'Назначено обследование', 'Обследовать']],
  ['план лечения', /(?<!\p{L})План лечения(?!\p{L})/giu, ['План лечебных мероприятий', 'Пл. лечения', 'Тактика лечения']],
  ['рекомендации', /(?<!\p{L})Рекомендации(?!\p{L})/giu, ['Рек.', 'Рекомендовано', 'Рекомендации при выписке', 'Даны рекомендации']],
  ['проведённое лечение', /(?<!\p{L})Провед[её]нное лечение(?!\p{L})/giu, ['Леч.', 'Получал(а) лечение', 'Проведено лечение', 'Терапия']],
  ['результаты', /(?<!\p{L})(?:Результаты (?:обследования|исследований)|(?<!План\s)Обследования?)(?=\s*:)/giu, ['Рез-ты обследования', 'Данные обследования', 'Лабораторно-инструментальные данные', 'Обследован(а)']],
  ['врач', /(?<!\p{L})Врач(?=\s+\p{Lu}\p{Ll}+\s+\p{Lu}\.)/gu, ['Вр.', 'Леч. врач', 'Врач-ординатор', 'Лечащий врач:', 'Подпись врача:']],
  ['выписной эпикриз', /(?<!\p{L})Выписной эпикриз(?!\p{L})/giu, ['Эпикриз выписной', 'Выписка из медицинской карты стационарного больного', 'Заключительный эпикриз', 'Эпикриз при выписке']],
  ['лист назначений', /(?<!\p{L})Лист назначений(?!\p{L})/giu, ['Лист врачебных назначений', 'Назначения врача', 'Врачебные назначения']],
  ['дневники', /(?<!\p{L})(?:Дневники(?: наблюдения)?|Дневник)(?!\p{L})/giu, ['Дневниковые записи', 'Ежедневные осмотры', 'Динамическое наблюдение']],
  ['заведующий', /(?<!\p{L})Осмотр заведующего отделением(?!\p{L})/giu, ['Осмотр зав. отделением', 'Совместный осмотр с зав. отд.', 'Обход заведующего отделением']],
  ['первичный осмотр', /(?<!\p{L})Первичный осмотр(?!\p{L})/giu, ['Осмотр при поступлении', 'Первичный врачебный осмотр', 'Осмотр в приёмном покое']],
  ['обоснование', /(?<!\p{L})Обоснование клинического диагноза(?!\p{L})/giu, ['Обоснование диагноза', 'Клинический диагноз и его обоснование', 'Обосн. клин. диагноза']],
  ['клинический диагноз', /(?<!\p{L})Клинический диагноз(?=\s*:)/giu, ['Клин. диагноз', 'Ds клинический', 'Диагноз клинический', 'DS']],
  ['заключительный диагноз', /(?<!\p{L})(?:Заключительный диагноз|Диагноз заключительный)(?=\s*:)/giu, ['Диагноз при выписке', 'Ds заключительный', 'Закл. диагноз', 'Окончательный диагноз']],
  ['дата поступления', /(?<!\p{L})Дата поступления(?!\p{L})/giu, ['Поступление', 'Дата госпитализации', 'Поступил(а)', 'Дата и время поступления']],
  ['дата выписки', /(?<!\p{L})Дата выписки(?!\p{L})/giu, ['Выписка', 'Выписан(а)', 'Дата и время выписки', 'Выбыл(а)']],
];
for (const [name, re, l] of SYN) for (const w of l) FORMS[`${name} → «${w}»`] = t => t.replace(re, (m, ...a) => { const s = a[a.length - 1], at = a[a.length - 2]; void s; return m === m.toUpperCase() && m.length > 4 ? w.toUpperCase() : /^\p{Ll}/u.test(m) && at ? w[0].toLowerCase() + w.slice(1) : w; }).replace(/\.\.(?!\.)/g, '.');
const count = l => { const m = new Map(); for (const f of l) m.set(f.rule, (m.get(f.rule) || 0) + 1); return m; };
function check(text) {
  const base = count(E.run(text).findings), out = [];
  for (const [name, f] of Object.entries(FORMS)) { const t = f(text); if (t === text) continue; const r = E.run(t), n = count(r.findings), extra = [], lost = []; for (const [k, v] of n) if (v > (base.get(k) || 0)) extra.push(k); for (const [k, v] of base) if (v > (n.get(k) || 0)) lost.push(k); out.push({ name, extra, lost, errors: r.errors, text: t, findings: r.findings }); }
  return out;
}
/** Карты без дефектов: clean и помеченные clean в отложенных наборах. */
const cleanCharts = dirs => dirs.flatMap(d => { const p = path.isAbsolute(d) ? d : path.join(FIX, d); return fs.readdirSync(p).filter(f => f.endsWith('.txt') && (!fs.existsSync(path.join(p, f.replace('.txt', '.json'))) || JSON.parse(fs.readFileSync(path.join(p, f.replace('.txt', '.json')), 'utf8')).clean !== false)).map(f => ({ id: path.basename(d) + '/' + f, text: fs.readFileSync(path.join(p, f), 'utf8') })); });
module.exports = { FORMS, check, cleanCharts };
/** Проверка списка карт; карты делятся между процессами, чтобы прогон укладывался в полминуты. */
function runAll(dirs, jobs = Math.min(3, Math.max(1, require('os').cpus().length - 1))) {
  const { spawn } = require('child_process');
  return Promise.all(Array.from({ length: jobs }, (_, i) => new Promise((ok, no) => { let o = '', e = ''; const p = spawn(process.execPath, [__filename, `--part=${i}/${jobs}`, ...dirs]); p.stdout.on('data', d => o += d); p.stderr.on('data', d => e += d); p.on('close', c => c ? no(new Error(e)) : ok(JSON.parse(o))); }))).then(l => ({ charts: l.reduce((s, x) => s + x.charts, 0), n: l.reduce((s, x) => s + x.n, 0), bad: l.flatMap(x => x.bad) }));
}
function part(dirs, i, k) {
  const L = cleanCharts(dirs).filter((_, j) => j % k === i), bad = []; let n = 0;
  for (const c of L) for (const r of check(c.text)) { n++; if (r.extra.length || r.errors.length) bad.push({ form: r.name, id: c.id, rules: r.extra, errors: r.errors.length, sample: r.findings.filter(f => r.extra.includes(f.rule)).map(f => `${f.rule} | ${f.message.slice(0, 160)} | ${f.evidence[0].quote.slice(0, 80)}`) }); }
  return { charts: L.length, n, bad };
}
const defaults = () => ['clean', 'blind-a', 'blind-b', 'blind-c', 'blind-d'].filter(d => fs.existsSync(path.join(FIX, d)));
module.exports = { FORMS, check, cleanCharts, runAll, defaults };
if (require.main === module) {
  const a = process.argv.slice(2), v = a.includes('--verbose'), dirs = a.filter(x => !x.startsWith('--')), D = dirs.length ? dirs : defaults(), pt = a.find(x => x.startsWith('--part='));
  if (pt) { const [i, k] = pt.slice(7).split('/').map(Number); process.stdout.write(JSON.stringify(part(D, i, k))); }
  else runAll(D).then(({ charts, n, bad }) => { const by = {}; for (const b of bad) { (by[b.form] = by[b.form] || []).push(b.id + ': ' + b.rules.join(' ')); if (v) for (const s of b.sample) console.log(b.form, '|', b.id, s); }
    console.log(`Карт без дефектов: ${charts}; вариантов оформления проверено: ${n}; с ложными замечаниями: ${bad.length} (${(100 * bad.length / n).toFixed(1)} %)`);
    for (const [k, l] of Object.entries(by).sort((x, y) => y[1].length - x[1].length)) console.log(`  ${k}: ${l.length}` + (v ? '' : ' — ' + l.slice(0, 3).join('; '))); });
}
