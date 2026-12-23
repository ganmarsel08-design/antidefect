// Находки независимого ревью безопасности: каждая закреплена тестом. Все данные вымышленные.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs');
const C = require('../check/core.js'), DX = require('../extract/docx.js'), JSZip = require('../vendor/jszip/jszip.min.js'), E = require('../defects/index.js');
const mask = (t, known) => C.maskRange(t, C.maskSpans(t, known), 0, t.length), enc = s => new TextEncoder().encode(s);
const deps = { readDocx: DX.readDocx, JSZip, htmlToText: h => h.replace(/<[^>]+>/g, ' ') };
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', doc = b => `<w:document ${W}><w:body>${b}</w:body></w:document>`, p = t => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;

test('маскирование: двойная фамилия не ломает отчёт', () => { const r = mask('Врач Петрова-Водкина А.И.\nОсмотр Петровой-Водкиной А.И. и Петрова-Водкина'); assert.ok(!/Водкин/.test(r), r); });
test('маскирование: черта для подписи не подвешивает программу', () => { for (const s of ['Врач ' + '-'.repeat(20000), 'врач-'.repeat(4000), 'Врач ' + '_'.repeat(20000), 'зам ' + 'а.'.repeat(5000)]) { const t = Date.now(); C.maskSpans(s); assert.ok(Date.now() - t < 1500, `${s.slice(0, 8)} ${Date.now() - t} мс`); } });
test('маскирование: фамилия из карты скрывается и в комментарии врача, и в другом падеже', () => {
  const t = 'ФИО: Сулейменова Айгерим Ерлановна', sp = C.maskSpans(t), r = mask('У Сулейменовой PEEP был 5,5; мать Айгерим не возражает', sp.known); assert.ok(!/Сулейменов|Айгерим/.test(r), r); assert.match(r, /PEEP был 5,5/);
});
test('маскирование: ИИН, телефоны, документы в разных записях', () => {
  for (const s of ['ИИН 990101 300 123', 'ИИН 990101-300123', 'ИИН: 990101300123', 'Удостоверение личности № 012345678', 'удостоверение № 012345678', 'жеке куәлік № 012345678', 'тел. 8 (7142) 54-12-34', 'Телефон 701 123 45 67', '(701) 123-45-67', '+7.701.123.45.67', 'тел.: 54-12-34', '87011234567', '+7 (701) 123-45-67']) { const r = mask(s); assert.ok(!/\d{2}/.test(r), `${s} → ${r}`); }
});
test('маскирование: номера карт и адреса', () => {
  for (const s of ['№ истории болезни: 4567', 'Номер карты: 4567', 'История № 4567', 'МКСБ № 4567', 'Медицинская карта стационарного пациента №: 4567', 'И/б № 45671', 'карта № 417', 'Карта стационарного больного № 12-345/26']) { const r = mask(s); assert.ok(/\[номер\]/.test(r) && !/\d{2}/.test(r), `${s} → ${r}`); }
  for (const s of ['Адрес | г. Костанай, ул. Примерная 5', 'Прописан: г. Костанай, ул. Примерная, 5', 'Место прописки: Костанай, Примерная 5', 'Житель г. Костанай', 'Жительница п. Примерный', 'Адрес: Костанай, Примерная 5']) { const r = mask(s); assert.ok(/\[адрес\]/.test(r) && !/Костанай|Примерн/.test(r), `${s} → ${r}`); }
});
test('маскирование: имена без привычной метки', () => {
  const no = /Сулейменов|Бауыржан|Оспанов|ОСПАНОВ|Есенгельды|Ким(?!\p{L})|Жумабек|Айгүл|Сериковн/u;
  for (const s of ['Фамилия, имя, отчество: Сулейменов Бауыржан', 'Ф.И.О.:\nСулейменов Бауыржан', 'ФИО | Дата рождения\nСулейменов Бауыржан | 01.01.1990', 'Фамилия: Сулейменов\nИмя: Бауыржан', 'Больной ОСПАНОВ поступил', 'Осмотрел Е.Оспанов', 'Д-р Есенгельды', 'доктор Есенгельды осмотрел', 'Врач Ким', 'Врач Ким.\nСмотрел Ким, без изменений', 'Подпись /Жумабек/', 'Со слов матери Айгүл Сериковны']) { const r = mask(s); assert.ok(!no.test(r), `${s} → ${r}`); }
});
test('маскирование: короткий номер карты не портит даты и дозы', () => { const t = 'Карта № 2026. Поступил 09.02.2026', sp = C.maskSpans(t); assert.equal(C.maskLoose('Запись 09.02.2026, доза 2026', t, sp), 'Запись 09.02.2026, доза [номер]'); const u = 'Карта № 417 … карта № 418'; assert.equal(C.maskLoose('разные номера карты: 417 и 418; 417,5', u, C.maskSpans(u)), 'разные номера карты: [номер] и [номер]; 417,5'); });
test('маскирование не трогает медицинские слова', () => { for (const s of ['Врач назначил терапию', 'Больной СЕПСИС', 'Проба Манту', 'Пациент ИВЛ', 'С. aureus', 'Т.Бил 120', 'Доктор осмотрел', 'Имя файла', 'Апгар 7/8 баллов', 'PEEP 5,5, FiO2 0,25', 'Нарушение по типу Синдром Дауна']) assert.equal(mask(s), s); });

test('решение врача не переходит на соседнее одинаковое замечание', () => {
  const f = (sec, q) => ({ rule: 'CON-05', evidence: [{ quote: q }], place: { section: sec } }), a = [f('Дневник 10.02.2026 09:00', 'PEEP 55'), f('Дневник 11.02.2026 09:00', 'PEEP 55')], k = C.keys(a); assert.notEqual(k[0], k[1]);
  const d = { [k[0]]: { status: 'ok', comment: 'запись 10.02' } }, r = C.reconcile([a[1]], d); assert.equal(d[r.keys[0]], undefined, 'решение не унаследовано'); assert.equal(r.gone.length, 1);
  const same = [f('Дневник', 'PEEP 55'), f('Дневник', 'PEEP 55')], s = C.keys(same); assert.equal(new Set(s).size, 2); assert.ok(!s.includes(C.keys([same[1]])[0]), 'при изменении числа одинаковых решение сбрасывается');
});
test('кодировки: оборванный UTF-8, cp866, UTF-16 без метки, казахский KZ-1048', async () => {
  const t = 'ДНЕВНИК 10.02.2026 09:00. Состояние тяжёлое, врач осмотрел пациента. Диагноз: пневмония.', u8 = enc(t);
  const cut = await C.readFile(u8.subarray(0, u8.length - 2), deps); assert.match(cut.text, /ДНЕВНИК/); assert.ok(cut.warnings.length);
  const le = new Uint8Array(t.length * 2); [...t].forEach((c, i) => { const n = c.charCodeAt(0); le[i * 2] = n & 255; le[i * 2 + 1] = n >> 8; }); assert.equal((await C.readFile(le, deps)).text, t);
  const be = new Uint8Array(le.length); for (let i = 0; i < le.length; i += 2) { be[i] = le[i + 1]; be[i + 1] = le[i]; } assert.equal((await C.readFile(be, deps)).text, t);
  const table = enc => { const m = new Map(); for (let b = 128; b < 256; b++) m.set(new TextDecoder(enc).decode(new Uint8Array([b])), b); return m; }, m866 = table('ibm866'); assert.equal((await C.readFile(Uint8Array.from([...t].map(c => c.charCodeAt(0) < 128 ? c.charCodeAt(0) : m866.get(c))), deps)).text, t);
  const m1251 = table('windows-1251'), KZ = { 'Қ': 0x8D, 'қ': 0x9D, 'ң': 0xBE, 'Ң': 0xBD, 'ә': 0xBC, 'Ұ': 0xA1, 'ғ': 0xBA, 'ө': 0xB4, 'ү': 0xBF, 'і': 0xB3, 'ұ': 0xA2, 'һ': 0x9E }, kz = 'НАУҚАСТЫҢ жағдайы ауыр, дәрігер қарады, өкпе, жүрек, тұрақты';
  assert.equal((await C.readFile(Uint8Array.from([...kz].map(c => c.charCodeAt(0) < 128 ? c.charCodeAt(0) : KZ[c] || m1251.get(c))), deps)).text, kz);
  assert.equal((await C.readFile(Uint8Array.from([...t].map(c => c.charCodeAt(0) < 128 ? c.charCodeAt(0) : m1251.get(c))), deps)).text, t);
});
test('HTML узнаётся и без <html> в начале', () => { for (const s of ['<?xml version="1.0"?><!DOCTYPE html><html><body>а</body></html>', '<!-- выгрузка --><html><body>а', '<meta charset="utf-8"><table><tr><td>а</td></tr></table>', '<div>а</div>', '<!doctype html><p>а']) assert.ok(C.isHtml(s), s); for (const s of ['<5 мг/л', 'СРБ <5', 'текст <b>']) assert.ok(!C.isHtml(s), s); });
test('пустые нули: длинная строка не подвешивает программу', () => { const s = 'Трансфузия: 0; '.repeat(400) + 'Диурез: 100', t = Date.now(), r = C.cleanZeros(s); assert.ok(Date.now() - t < 500); assert.equal(r.n, 400); assert.match(r.text, /Диурез: 100/); assert.match(C.cleanZeros('ЧСС 120; Трансфузия: 0;').text, /^ЧСС 120$/); });

test('Word: вложенная таблица не стирает текст внешней', () => {
  const r = DX.documentXmlToText(doc(`<w:tbl><w:tr><w:tc>${p('Дата поступления 05.03.2026 09:00')}</w:tc><w:tc>${p('Диагноз: пневмония')}<w:tbl><w:tr><w:tc>${p('внутр 1')}</w:tc><w:tc>${p('внутр 2')}</w:tc></w:tr></w:tbl>${p('после')}</w:tc></w:tr></w:tbl>`)).text;
  for (const s of ['Дата поступления 05.03.2026 09:00', 'Диагноз: пневмония', 'внутр 1 | внутр 2', 'после']) assert.ok(r.includes(s), s + ' нет в: ' + r);
});
test('Word: карта внутри одной большой ячейки читается по строкам', () => { const r = DX.documentXmlToText(doc(`<w:tbl><w:tr><w:tc>${p('Строка 1')}${p('Строка 2')}</w:tc></w:tr></w:tbl>`)).text; assert.equal(r, 'Строка 1\nСтрока 2'); });
test('Word: неразрывный дефис, символы, перемещённый текст, вложенный документ', () => {
  const t = x => DX.documentXmlToText(doc(`<w:p>${x}</w:p>`));
  assert.equal(t('<w:r><w:t>250</w:t><w:noBreakHyphen/><w:t>500 мг</w:t></w:r>').text, '250-500 мг');
  assert.equal(t('<w:r><w:t>37,5</w:t><w:sym w:font="Symbol" w:char="F0B0"/><w:t>С</w:t></w:r>').text, '37,5°С');
  const u = t('<w:r><w:t>а</w:t><w:sym w:font="Wingdings" w:char="F0E8"/></w:r>'); assert.ok(u.warnings.some(w => /символ/.test(w)));
  assert.equal(t('<w:moveFrom><w:r><w:t>старое</w:t></w:r></w:moveFrom><w:moveTo><w:r><w:t>новое</w:t></w:r></w:moveTo>').text, 'новое');
  assert.equal(t('<m:oMath><m:r><m:t>5 мг</m:t></m:r></m:oMath>').text, '5 мг');
  assert.ok(DX.documentXmlToText(doc('<w:altChunk r:id="x"/>')).warnings.some(w => /вложенный документ/.test(w)));
});
test('Word: испорченная разметка не подвешивает чтение', () => { const t = Date.now(); DX.documentXmlToText(doc('<w:p '.repeat(60000))); assert.ok(Date.now() - t < 2000, `${Date.now() - t} мс`); });
test('Word: колонтитул из пробелов не считается непрочитанным текстом', async () => {
  const z = new JSZip(); z.file('word/document.xml', doc(p('Текст'))); z.file('word/header1.xml', `<w:hdr ${W}><w:p><w:r><w:t xml:space="preserve"> </w:t></w:r></w:p></w:hdr>`); z.file('word/header2.xml', `<w:hdr ${W}>${p('Карта № 5')}</w:hdr>`);
  const r = await DX.readDocx(await z.generateAsync({ type: 'uint8array' }), { JSZip }); assert.equal(r.warnings.length, 1); assert.match(r.warnings[0], /header2/);
});
test('одна ошибочная дата выписки не рассыпается на сотни замечаний', () => {
  const d = i => `${String(i % 28 + 1).padStart(2, '0')}.${String(Math.floor(i / 28) + 1).padStart(2, '0')}.2026`; let t = 'Дата поступления: 01.01.2026 09:00\nДата выписки: 02.01.2026\n\nДневники\n'; for (let i = 0; i < 200; i++) t += `${d(i)} 09:00 Состояние удовлетворительное. ЧСС 70, АД 120/80. Врач Образцов О.О.\n`;
  const n = E.run(t).findings.filter(f => f.rule === 'CHR-04').length; assert.ok(n >= 1 && n <= 3, `замечаний CHR-04: ${n}`);
});
test('десятки тысяч пустых строк не подвешивают проверку', () => { const t = Date.now(); E.run('Дата поступления: 01.01.2026\n' + '\n'.repeat(80000) + '02.01.2026 09:00 Состояние удовлетворительное.'); assert.ok(Date.now() - t < 3000, `${Date.now() - t} мс`); });
void path; void fs;
