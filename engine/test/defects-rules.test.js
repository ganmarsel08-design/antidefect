'use strict';
// Правила проверки документации: каждое правило срабатывает на заложенном дефекте и молчит на картах без дефектов.
// Все карты вымышлены (fixtures/defects).
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const E = require('../defects/index.js'), Cat = require('../defects/catalog.js'), Src = require('../defects/sources.js'), T = require('../defects/text.js');
const FIX = path.join(__dirname, 'fixtures/defects'), read = f => fs.readFileSync(path.join(FIX, f), 'utf8');
const clean = Object.fromEntries(fs.readdirSync(path.join(FIX, 'clean')).map(f => [f.replace('.txt', ''), read('clean/' + f)]));
const cards = JSON.parse(read('mutations.json'));
const apply = c => c.edits.reduce((t, e) => { assert.ok(t.includes(e.find), c.id + ': фрагмент не найден'); return t.replace(e.find, () => e.replace); }, clean[c.base]);
const rules = t => E.run(t).findings.map(f => f.rule);

test('каталог и источники целы: у каждого правила есть обработчик, акт, пункт, цитата, редакция и подсказка', () => {
  assert.equal(Cat.RULES.length, 78); assert.equal(new Set(Cat.RULES.map(r => r.id)).size, 78);
  for (const r of Cat.RULES) {
    assert.equal(typeof E.REG[r.id], 'function', r.id); assert.ok(Cat.CLASSES[r.cls] && Cat.SEVERITIES[r.severity] && Cat.MODULES[r.module], r.id);
    for (const k of ['title', 'applies', 'basis', 'not', 'fix']) assert.ok(r[k] && r[k].length > 5, r.id + '.' + k);
    assert.ok(r.sources.length, r.id); for (const s of r.sources) { const x = Src.get(s); assert.ok(x.clause && x.quote && x.number && /^\d\d\.\d\d\.\d{4}$/.test(x.edition) && /^https:\/\/adilet\.zan\.kz\/rus\/docs\/[A-Z]\d+$/.test(x.url), r.id + ' → ' + s); }
  }
});
test('подсказки не предлагают датировать задним числом и не содержат готовых фактов', () => {
  for (const r of Cat.RULES) { assert.ok(!/задним\s+числом/i.test(r.fix.replace(/задним числом не [а-яё]+/gi, '')), r.id); assert.ok(!/\d+\s*(?:мг|мл|уд\/мин|°C|г\/л)/.test(r.fix), r.id + ': число в подсказке'); }
});
for (const [name, t] of Object.entries(clean)) test('карта без дефектов — ни одного замечания: ' + name, () => { const r = E.run(t); assert.deepEqual(r.errors, []); assert.deepEqual(r.findings.map(f => f.rule + ' ' + f.message), []); });
for (const c of cards) test(`${c.id}: ${c.expect.length ? 'дефект найден' : 'ложного замечания нет'}`, () => {
  const t = apply(c), r = E.run(t), got = r.findings.map(f => f.rule); assert.deepEqual(r.errors, []);
  for (const x of c.expect) assert.ok(got.includes(x), `${c.id}: нет ${x}, есть ${got}`);
  assert.deepEqual(got.filter(x => !c.expect.includes(x) && !(c.allow || []).includes(x)), [], c.id + ': лишние');
});
test('каждое правило проверено хотя бы одной картой с дефектом', () => { const s = new Set(cards.flatMap(c => c.expect)); for (const d of ['blind-a', 'blind-b', 'blind-c', 'blind-d']) for (const f of fs.readdirSync(path.join(FIX, d)).filter(x => x.endsWith('.json'))) for (const x of [].concat(JSON.parse(read(d + '/' + f)).expected || [])) s.add(x.rule); assert.deepEqual(Cat.RULES.map(r => r.id).filter(x => !s.has(x)), []); });
test('цитаты дословны, место и строка верны, текст карты не меняется', () => {
  for (const c of cards) { const t = apply(c), copy = String(t), r = E.run(t); assert.equal(t, copy); const lines = t.split('\n');
    for (const f of r.findings) for (const e of f.evidence) { assert.equal(e.quote, t.slice(e.start, e.end)); assert.ok(lines[e.line - 1].includes(e.quote.split('\n')[0]), f.rule); } }
});
test('карты не влияют друг на друга: результат не зависит от того, что проверяли раньше', () => {
  const t = apply(cards[0]), a = JSON.stringify(E.run(t)); for (const x of Object.values(clean)) E.run(x); assert.equal(JSON.stringify(E.run(t)), a);
});
test('пустой текст, мусор и не карта не роняют проверку', () => { for (const t of ['', ' \n ', ' '.repeat(3000) + 'х', '\n\n\nх', 'привет', '0'.repeat(5000), '.'.repeat(3000) + '\n' + '|'.repeat(3000), 'а '.repeat(5000)]) assert.deepEqual(E.run(t).errors, []); assert.throws(() => E.run(null), TypeError); });

// ── Дробные параметры ИВЛ (задача № 50) и другие числа ────────────────────────
const vent = s => clean['neo-ru'].replace('PEEP 5,5, FiO2 0,25', s);
for (const s of ['PEEP 5.5, FiO2 0,25', 'PEEP 5,5, FiO2 0,25', 'PEEP: 5,5 см вод. ст., FiO2 0.25', 'ПДКВ 5.5, FiO2 0,25', 'PEEP=5,5; FiO2 0,25', 'PEEP 5 , FiO2 0,25']) test('дробное давление не считается ошибкой: ' + s, () => assert.deepEqual(rules(vent(s)).filter(x => /VAL|FMT|CON/.test(x)), []));
for (const s of ['PEEP 55, FiO2 0,25', 'PEEP 55 см вод. ст., FiO2 0,25', 'ПДКВ 55, FiO2 0,25']) test('потерянная запятая замечена: ' + s, () => { const f = E.run(vent(s)).findings.find(x => x.rule === 'VAL-01'); assert.ok(f); assert.match(f.evidence[0].quote, /55/); });
test('даты: разные записи одной даты, несуществующие даты, дроби и дозы не даты', () => {
  const d = s => T.findDates(s).filter(x => x.valid).map(x => T.fmtDay(x.day));
  for (const s of ['14.03.2026', '14.03.26г.', '14/03/2026', '14 марта 2026 г.', '2026 жылғы 14 наурыз', '2026-03-14']) assert.deepEqual(d(s), ['14.03.2026'], s);
  for (const s of ['АД 120/80', '5.5 мг', '1.25.3', 'доза 0.5-1.0 мг']) assert.deepEqual(d(s), [], s);
});
test('отрицания: русские, казахские; «не исключена» — не отрицание', () => {
  const n = (s, w) => { const i = s.indexOf(w); return !!T.negated(s, i, i + w.length); };
  assert.ok(n('Данных за пневмонию нет', 'пневмонию')); assert.ok(n('Судороги отсутствуют', 'Судороги')); assert.ok(n('Аллергию отрицает', 'Аллергию')); assert.ok(!n('Пневмония не исключена', 'Пневмония')); assert.ok(!n('Выявлена пневмония', 'пневмония'));
});

// ── Точность на картах независимых авторов (уже использованы при доработке — это регрессия, а не оценка) ──
const { load, measure } = require('./tools/defects-metrics.js');
for (const [dir, min] of [['blind-a', [47, 47, 2]], ['blind-b', [50, 50, 0]], ['blind-c', [33, 33, 1]], ['blind-d', [34, 35, 1]]]) test(`карты независимого автора ${dir}: не хуже достигнутого`, () => {
  const m = measure(load(path.join(FIX, dir))); assert.equal(m.expected, min[1]); assert.ok(m.found >= min[0], `найдено ${m.found}`); assert.ok(m.extra <= min[2], `лишних ${m.extra}`); assert.equal(m.cleanSilent, m.clean); assert.equal(m.quotesExact, m.quotes); assert.equal(m.errors, 0);
});
test('время проверки растёт без взрыва: длинная карта и строки-ловушки', () => {
  const big = Object.values(clean).join('\n\n').repeat(12); const t0 = Date.now(); E.run(big); const t = Date.now() - t0; assert.ok(t < 20000, `${big.length} знаков за ${t} мс`);
  for (const s of ['1.1.'.repeat(4000), 'не '.repeat(6000), 'Диагноз: ' + 'А00.0 '.repeat(3000), 'врач '.repeat(5000), '(((('.repeat(3000), '12:'.repeat(5000), ' '.repeat(30000) + 'х', 'мг/кг '.repeat(5000), '5,'.repeat(8000), '\n'.repeat(20000) + 'х']) { const a = Date.now(); E.run(s); assert.ok(Date.now() - a < 5000, JSON.stringify(s.slice(0, 12)) + ' ' + (Date.now() - a) + ' мс'); }
});

// Одна и та же карта, оформленная иначе (заголовки, даты, время, порядок разделов, синонимы подписей), не должна давать новых замечаний
test('карты без дефектов, переоформленные принятыми способами, остаются без новых замечаний', async () => {
  const { runAll, defaults } = require('./tools/defects-forms.js'), r = await runAll(defaults());
  assert.ok(r.charts >= 28 && r.n >= 1800, `карт ${r.charts}, вариантов ${r.n}`);
  assert.deepEqual(r.bad.map(b => `${b.form} | ${b.id} | ${b.rules.join(' ')}`), []);
});
