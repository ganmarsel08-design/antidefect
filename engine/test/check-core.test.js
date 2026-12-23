'use strict';
// Логика экрана проверки: чтение файлов, решения врача, сохранённая работа, маскирование, отчёт .docx. Только вымышленные данные.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const C = require('../check/core.js'), R = require('../check/report.js'), E = require('../defects/index.js'), JSZip = require('../vendor/jszip/jszip.min.js'), { readDocx } = require('../extract/docx.js');
const FIX = path.join(__dirname, 'fixtures/defects'), samples = require('../check/samples.js');
const deps = { readDocx, JSZip, htmlToText: h => h.replace(/<[^>]+>/g, ' ') };
const b = s => new Uint8Array(Buffer.from(s, 'utf8')), code = c => e => e instanceof C.CheckError && e.code === c && e.message.length > 10;
const cp1251 = s => Uint8Array.from([...s].map(ch => { const c = ch.codePointAt(0); return c < 128 ? c : c >= 0x410 && c <= 0x44F ? c - 0x410 + 0xC0 : c === 0x451 ? 0xB8 : c === 0x401 ? 0xA8 : 63; }));

test('текст читается в UTF-8, UTF-8 с BOM, windows-1251, UTF-16 LE/BE', async () => {
  const s = 'Диагноз: пневмония, PEEP 5,5';
  const le = Buffer.from('\uFEFF' + s, 'utf16le'), be = Buffer.from(le).swap16();
  for (const x of [b(s), b('\uFEFF' + s), cp1251(s), new Uint8Array(le), new Uint8Array(be)]) assert.equal((await C.readFile(x, deps)).text, s);
});
test('неподходящие файлы получают понятный отказ, а не мусор', async () => {
  await assert.rejects(C.readFile(new Uint8Array(0), deps), code('EMPTY')); await assert.rejects(C.readFile(b('%PDF-1.7 …'), deps), code('PDF')); await assert.rejects(C.readFile(b('{\\rtf1 …}'), deps), code('RTF'));
  await assert.rejects(C.readFile(Uint8Array.from([0xD0, 0xCF, 0x11, 0xE0, 1, 2]), deps), code('OLE')); await assert.rejects(C.readFile(Uint8Array.from([0x89, 0x50, 0x4E, 0x47, 1]), deps), code('IMAGE'));
  await assert.rejects(C.readFile(Uint8Array.from([0x50, 0x4B, 3, 4, 9, 9, 9]), deps), e => e instanceof C.CheckError); await assert.rejects(C.readFile(b('  \n '), deps), code('NO_TEXT')); await assert.rejects(C.readFile({ length: 11 * 1024 * 1024 }, deps), code('TOO_LARGE'));
});
test('переводы строк и невидимые символы приводятся к одному виду до проверки', () => assert.equal(C.normalize('а\r\nб\rв\u00A0г\u200Bд\u202E\u0007'), 'а\nб\nв гд'));

test('решение врача сохраняется при правке другого места и сбрасывается при правке самой цитаты', () => {
  const t = samples[0].text, f = E.run(t).findings, k = C.keys(f), i = f.findIndex(x => x.rule === 'VAL-01'), d = { [k[i]]: { status: 'ok', comment: '', title: f[i].title, quote: f[i].evidence[0].quote } };
  assert.equal(new Set(k).size, k.length);
  const far = E.run('Пометка сверху\n' + t).findings, a = C.reconcile(far, d); assert.equal(a.gone.length, 0); assert.ok(a.keys.includes(k[i]));
  const fixed = E.run(t.replace('PEEP 55', 'PEEP 5,5')).findings, z = C.reconcile(fixed, d); assert.equal(z.gone.length, 1); assert.equal(z.gone[0].status, 'ok'); assert.ok(!fixed.some(x => x.rule === 'VAL-01'));
});
test('сохранённая работа: текст и решения возвращаются без изменений', () => {
  const s = { engine: 'x', saved: '01.01.2026', name: 'n', text: 'Карта «1»\n<b>&\t"', warnings: ['колонтитул'], decisions: { 'A|b': { status: 'no', comment: 'к', title: 't', quote: 'q' } } }, w = C.unpack(C.pack(s));
  assert.equal(w.text, s.text); assert.deepEqual({ ...w.decisions }, s.decisions); assert.deepEqual(w.warnings, s.warnings);
});
test('чужой или испорченный файл работы не принимается, лишние поля отбрасываются', () => {
  for (const x of ['', '{', '[]', 'null', '{"format":"другое","text":"а"}', '{"format":"antidefect-check","v":2,"text":"а"}', '{"format":"antidefect-check","v":1,"text":5}']) assert.throws(() => C.unpack(x), C.CheckError, x);
  const w = C.unpack('{"format":"antidefect-check","v":1,"text":"а","findings":[{"title":"подделка"}],"name":{"x":1},"decisions":{"__proto__":{"status":"ok"},"k":{"status":"взлом","comment":5},"z":{"status":"ok","comment":"' + 'я'.repeat(9000) + '"}}}');
  assert.deepEqual(Object.keys(w.decisions).filter(k => k !== '__proto__'), ['z']); assert.equal(w.decisions.z.comment.length, C.LIMIT.comment); assert.equal(w.name, ''); assert.equal(w.findings, undefined); assert.equal({}.status, undefined);
});
test('фильтры и счётчики', () => {
  const it = [['high', 'confirmed', 'ok'], ['high', 'likely', null], ['low', 'format', 'no']].map(([severity, cls, status]) => ({ status, f: { severity, cls, group: 'Г' } }));
  assert.equal(C.filter(it, { status: 'todo' }).length, 1); assert.equal(C.filter(it, { status: 'all', severity: 'high', cls: 'likely' }).length, 1); const c = C.counts(it); assert.deepEqual([c.total, c.todo, c.ok, c.no, c.high, c.low], [3, 1, 1, 1, 2, 1]);
  assert.deepEqual([1, 2, 5, 11, 21, 112].map(n => C.plural(n, 'а', 'б', 'в')), ['а', 'б', 'в', 'в', 'а', 'в']);
});

test('маскирование: на вымышленных картах не остаётся фамилий и ИИН', () => {
  const rx = /(?<!\p{L})(?:Тестов|Пробн|Образцов|Макетов|Мысалов|Сынақ|Үлгі|Шаблонов|Донорск|Примеров|Гемов|Басшыев)\p{L}*|\d{12}/gu; let n = 0;
  for (const d of ['clean', 'blind-a', 'blind-b', 'blind-c', 'blind-d']) for (const f of fs.readdirSync(path.join(FIX, d)).filter(x => x.endsWith('.txt'))) { n++; const t = C.normalize(fs.readFileSync(path.join(FIX, d, f), 'utf8').replace('города Образцова', 'города')), m = C.maskRange(t, C.maskSpans(t), 0, t.length); assert.deepEqual(m.match(rx), null, d + '/' + f); }
  assert.ok(n >= 47);
});
test('маскирование не портит медицинский текст', () => {
  const t = 'Диагноз: болезнь Гиршпрунга, синдром Дауна. Врач ОАРИТ. PEEP 5,5 см вод. ст. Hb 120 г/л. Дата 14.03.2026 09:00. Ребёнок: Крупный. Пациент жалуется на боль. 1200000 тромбоцитов';
  assert.equal(C.maskRange(t, C.maskSpans(t), 0, t.length), t);
});
test('маскирование: телефон, адрес, номер карты, фамилия в другом падеже', () => {
  const t = 'Пациент: ИВАНОВ ИВАН ИВАНОВИЧ, проживает: г. Алматы, ул. Абая 10, кв. 5. Тел. +7 701 123-45-67\nИстория болезни № 15/7. Осмотр Иванова совместно с Ивановым', m = C.maskRange(t, C.maskSpans(t), 0, t.length);
  for (const x of ['ИВАН', 'Иванов', 'Абая', '701', '15/7']) assert.ok(!m.includes(x), x + ' → ' + m);
});
test('пустые нули убираются, диурез и дроби не трогаются', () => {
  const r = C.cleanZeros('Диурез: 0\nТрансфузия: 0; Зонд: 0 мл\nДренаж 1: 0,8 мл; Стул: 0\nСостояние тяжёлое; Трансфузия: 0'); assert.equal(r.text, 'Диурез: 0\nДренаж 1: 0,8 мл; Стул: 0\nСостояние тяжёлое'); assert.equal(r.n, 3);
});

const item = (f, n) => ({ n, title: f.title, cls: f.clsName, severity: f.severityName, sevKey: f.severity, place: f.place.section, line: f.place.line, message: f.message, quotes: f.evidence, fix: f.fix, basis: f.basis, sources: f.sources, limits: f.limits, status: n === 1 ? 'ok' : null, comment: n === 1 ? 'Проверил <b> & "кавычки"' : '' });
test('отчёт Word: открывается, содержит все замечания, цитаты, источники и решение; разметка из карты не исполняется', async () => {
  const fs_ = E.run(samples[0].text).findings, d = { date: '01.01.2026', version: 'x', name: 'a<b>', items: fs_.map((f, i) => item(f, i + 1)), notices: ['Вниманиe & <w:p/>'], acts: fs_[0].sources, gone: [{ title: 'Ушло', quote: 'q', status: 'ok', comment: '' }], summary: [], masked: true, scope: '' };
  const bytes = await R.build(d, JSZip), r = await readDocx(bytes, { JSZip });
  for (const f of fs_) { assert.ok(r.text.includes(f.title)); for (const e of f.evidence) for (const l of e.quote.split('\n')) assert.ok(r.text.includes(l), l); for (const s of f.sources) assert.ok(r.text.includes(s.quote) && r.text.includes(s.url)); }
  for (const x of ['a<b>', 'Проверил <b> & "кавычки"', 'не экспертное заключение', 'Решение врача: подтверждено', 'Ушло', 'проверьте его глазами']) assert.ok(r.text.includes(x), x);
  const z = await JSZip.loadAsync(bytes), xml = await z.file('word/document.xml').async('string'); assert.ok(!/<w:p\/><\/w:t>/.test(xml)); assert.ok(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(xml));
});
test('текст карты → Word → чтение: содержание не меняется', async () => {
  for (const s of [...samples.map(x => x.text), 'а\u0001б\n\n  отступ <тег> & «кавычки»\nконец']) { const r = await readDocx(await R.textDoc(C.normalize(s), JSZip), { JSZip }); const n = x => x.split('\n').map(l => l.trimEnd()).join('\n').replace(/\n{2,}/g, '\n').trim(); assert.equal(n(r.text), n(C.normalize(s))); }
});
test('карта из Word с таблицами проверяется так же, как текстом: дефекты примера находятся', async () => {
  const s = samples[0].text, a = E.run(C.normalize(s)).findings.map(f => f.rule).sort(), r = await C.readFile(await R.textDoc(s, JSZip), deps); assert.deepEqual(E.run(r.text).findings.map(f => f.rule).sort(), a); assert.ok(a.length >= 6);
});
test('собранный файл один, без внешних адресов загрузки, с запретом сети; сборка воспроизводима', () => {
  const html = fs.readFileSync(path.join(__dirname, '../../dist/antidefect.html'), 'utf8'), csp = /Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  assert.match(csp, /default-src 'none'/); assert.match(csp, /connect-src 'none'/); assert.ok(!/unsafe-eval/.test(csp)); assert.ok(!/script-src[^;]*unsafe-inline/.test(csp)); assert.ok(!/<(?:script|link|img|iframe)[^>]+(?:src|href)="(?!data:)/.test(html));
  const app = fs.readFileSync(path.join(__dirname, '../check/app.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../check/core.js'), 'utf8'); assert.ok(!/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|innerHTML|document\.write|\beval\(|new Function|console\./.test(app));
  require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'tools/build-check.js'), '--check']);
});
