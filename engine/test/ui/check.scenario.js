// Полный путь врача в собранном файле dist/antidefect.html: загрузка → замечания → решения → правка → сохранение → отчёт Word.
// Файл копируется в пустую папку; любой сетевой запрос и любая ошибка консоли — провал. Все карты вымышлены.
//   node engine/test/ui/check.scenario.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(__dirname, '..', '..', '..'), JSZip = require('../../vendor/jszip/jszip.min.js');
const R = require('../../check/report.js'), { readDocx } = require('../../extract/docx.js'), samples = require('../../check/samples.js');
const res = []; const step = (n, ok, extra) => { res.push(!!ok); console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok || extra === undefined ? '' : ' → ' + JSON.stringify(extra))); };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'antidefect-check-')), f = n => path.join(dir, n);
  fs.copyFileSync(path.join(ROOT, 'dist/antidefect.html'), f('a.html'));
  fs.writeFileSync(f('karta.docx'), Buffer.from(await R.textDoc(samples[0].text, JSZip)));
  fs.writeFileSync(f('karta.txt'), Buffer.from([...samples[1].text].map(ch => { const c = ch.codePointAt(0); return c < 128 ? c : c >= 0x410 && c <= 0x44F ? c - 0x410 + 0xC0 : c === 0x451 ? 0xB8 : c === 0x401 ? 0xA8 : c === 0x2014 || c === 0x2013 ? 0x96 : 63; })));
  fs.writeFileSync(f('skan.pdf'), '%PDF-1.7\n'); fs.writeFileSync(f('chuzhoy.json'), '{"a":1}');
  fs.writeFileSync(f('eksport.doc'), '<html><body><p>Дата рождения: 01.02.1980</p><p>Дата поступления: 10.03.2026 10:00</p><table><tr><td>Дата выписки</td><td>05.03.2026</td></tr></table><p>Выписан раньше. SpO2 193 %</p><script>window.pwned=1</script></body></html>');
  const b = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, process.env.CHROME ? { executablePath: process.env.CHROME } : {})), errs = [];
  const open = async o => { const c = await b.newContext(Object.assign({ acceptDownloads: true }, o)), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => errs.push(m.type() + ': ' + m.text())); p.on('request', r => { if (!/^(file|blob|data):/.test(r.url())) errs.push('СЕТЬ ' + r.url()); }); await p.goto('file://' + f('a.html')); return p; };
  const load = async (p, n) => { await p.waitForSelector('#start:not([hidden])'); await p.setInputFiles('#file', f(n)); await p.waitForSelector('#result:not([hidden])'); };
  const get = (p, s) => p.$$eval(s, l => l.map(x => x.textContent)), n = (p, s) => p.$$eval(s, l => l.length), txt = (p, s) => p.$eval(s, e => e.textContent);
  const dl = async (p, click) => { const [d] = await Promise.all([p.waitForEvent('download'), click()]); const to = f('dl-' + d.suggestedFilename()); await d.saveAs(to); return { name: d.suggestedFilename(), bytes: new Uint8Array(fs.readFileSync(to)) }; };
  try {
    const p = await open({ viewport: { width: 1360, height: 820 } });
    step('начальный экран: одно действие — выбрать файл; результат скрыт', await p.isVisible('#bFile') && !(await p.isVisible('#result')) && await p.isDisabled('#bPaste'));
    await p.setInputFiles('#file', f('skan.pdf')); await p.waitForSelector('#err:not([hidden])'); step('PDF: понятный отказ с тем, что делать', /скопируйте и вставьте/.test(await txt(p, '#err')));
    await p.setInputFiles('#file', f('chuzhoy.json')); await p.waitForFunction(() => /сохранённой проверки/.test(document.getElementById('err').textContent)); step('чужой JSON не открывается', !(await p.isVisible('#result')));

    await load(p, 'karta.docx');
    const N = await n(p, '.f'), sev = await p.$$eval('.f', l => l.map(x => ['high', 'medium', 'low'].findIndex(s => x.classList.contains(s))));
    step('карта .docx: замечания найдены, существенные первыми', N >= 6 && sev.every((x, i) => !i || sev[i - 1] <= x), { N, sev });
    step('первое замечание раскрыто: цитата, что сделать, основание с актом', await n(p, '.f.sel1 .q') >= 1 && await n(p, '.f.sel1 .do') === 1 && /ДСМ/.test(await txt(p, '.f.sel1 details summary')));
    const doc = await p.$$eval('#doc .l>div', l => l.map(x => x.textContent).join('\n')); const quotes = await p.$$eval('.f.sel1 .q', l => l.map(x => x.textContent.replace(/^.*?показать«/s, '').replace(/»$/, '')));
    step('цитаты дословно есть в показанном документе', quotes.length && quotes.every(q => doc.includes(q)), quotes);
    step('текст документа показан полностью', samples[0].text.trim().split('\n').filter(l => l.trim()).every(l => doc.includes(l.trim())));
    await p.click('.f.sel1 .q >> nth=-1'); await p.waitForTimeout(150); step('переход к цитате: место подсвечено и видно', await p.evaluate(() => [...document.querySelectorAll('mark.cur')].some(m => { const r = m.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; })));
    await p.click('#doc mark:not(.cur)'); step('щелчок по отметке в документе открывает замечание', await n(p, '.f.sel1') === 1 && await n(p, 'mark.cur') > 0);

    await p.click('.fh >> nth=0'); await p.fill('.f.sel1 .cm', 'Проверено с Ким А.А.'); await p.click('.f.sel1 [data-act=ok]');
    step('подтверждение: отметка поставлена, открыто следующее', await n(p, '.f.ok') === 1 && await p.$eval('.f.sel1', e => e.dataset.n) === '2');
    await p.click('.f.sel1 [data-act=no]'); step('отклонение', await n(p, '.f.no') === 1); await p.click('#toast button'); step('отмена последнего решения', await n(p, '.f.no') === 0 && await p.$eval('.f.sel1', e => e.dataset.n) === '2');
    await p.click('.f.sel1 [data-act=no]'); await p.click('[data-status=todo]'); step('фильтр «Не проверены»', await n(p, '.f') === N - 2); await p.click('[data-status=no]'); step('фильтр «Отклонены»', await n(p, '.f') === 1); await p.click('[data-status=all]');
    await p.selectOption('.sel select >> nth=0', 'low'); step('фильтр по значимости', await n(p, '.f') === await n(p, '.f.low')); await p.selectOption('.sel select >> nth=0', '');
    await p.focus('.fh >> nth=0'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); step('работа с клавиатуры: стрелки и Enter', await p.$eval('.f.sel1', e => e.dataset.n) === '3');

    await p.click('#bEdit'); await p.$eval('#area', a => { a.value = a.value.replace('PEEP 55', 'PEEP 5,5'); }); await p.click('#bRecheck'); await p.waitForSelector('#edit', { state: 'hidden' });
    step('исправленное место больше не замечание, решения сохранены', await n(p, '.f') === N - 1 && !(await get(p, '.f')).some(x => /PEEP 55/.test(x)) && await n(p, '.f.ok') === 1 && await n(p, '.f.no') === 1);
    await p.click('#bEdit'); await p.$eval('#area', a => { a.value = 'другое'; }); await p.click('#bCancel'); step('отмена правки возвращает прежний текст', (await txt(p, '#doc')).includes('PEEP 5,5'));

    await p.click('#bClose'); step('закрытие с несохранённым спрашивает', await p.isVisible('#dClose')); await p.click('#dClose [value=cancel]'); step('отмена закрытия ничего не теряет', await n(p, '.f') === N - 1);
    const work = await dl(p, () => p.click('#bSave')); step('файл работы: имя и содержание', /^antidefect-rabota-.*\.json$/.test(work.name) && JSON.parse(Buffer.from(work.bytes).toString()).text.includes('PEEP 5,5'), work.name);
    const rep = await dl(p, async () => { await p.click('#bReport'); await p.click('#bMake'); }), rt = (await readDocx(rep.bytes, { JSZip })).text;
    step('отчёт .docx: имя с расширением, отклонённое не вошло', /^antidefect-otchet-.*\.docx$/.test(rep.name) && /Не вошли в отчёт по выбору врача: 1/.test(rt), rep.name);
    step('отчёт: личные данные скрыты, решение и комментарий есть', !/Ким|Тестова|000000000017/.test(rt) && /Решение врача: подтверждено\. Проверено с \[ФИО\]/.test(rt));
    const rep2 = await dl(p, async () => { await p.click('#bReport'); await p.click('input[value=all]'); await p.uncheck('#mask'); await p.fill('#who', 'Эксперт'); await p.click('#bMake'); }), rt2 = (await readDocx(rep2.bytes, { JSZip })).text;
    step('отчёт без скрытия: все замечания и проверивший', /Проверено с Ким А\.А\./.test(rt2) && /отклонено/.test(rt2) && /Эксперт/.test(rt2) && !/Не вошли/.test(rt2));

    await p.click('#bClose'); await p.waitForSelector('#start:not([hidden])'); step('после закрытия карты на странице не остаётся её текста', !/Тестова|PEEP|Ким А/.test(await p.evaluate(() => document.querySelector('main').textContent + [...document.querySelectorAll('textarea,input')].map(x => x.value).join())));
    fs.writeFileSync(f('rabota.json'), Buffer.from(work.bytes)); await load(p, 'rabota.json'); step('сохранённая работа открывается с решениями и комментарием', await n(p, '.f') === N - 1 && await n(p, '.f.ok') === 1 && await n(p, '.f.no') === 1); await p.click('.f.ok .fh'); step('комментарий восстановлен', await p.$eval('.f.sel1 .cm', e => e.value) === 'Проверено с Ким А.А.');
    await p.click('#bClose'); await load(p, 'karta.txt'); const both = await txt(p, 'main'); step('вторая карта (windows-1251): свои замечания, ничего от первой', await n(p, '.f') >= 4 && !/PEEP|недонош/i.test(both) && await n(p, '.f.ok') === 0);
    await p.click('.sel1 [data-act=ok]'); const dt = await p.evaluateHandle(() => { const d = new DataTransfer(); d.items.add(new File(['чужая карта'], 'x.txt')); return d; }); await p.dispatchEvent('#doc', 'drop', { dataTransfer: dt }); step('файл, брошенный поверх открытой карты, её не заменяет', /закройте/.test(await txt(p, '#toast')) && !(await txt(p, '#doc')).includes('чужая карта'));
    await p.click('#bClose'); await p.click('#dClose [value=drop]'); await load(p, 'eksport.doc'); step('выгрузка HTML с расширением .doc читается, скрипт из неё не выполняется', (await get(p, '.ft')).some(x => /Выписка раньше поступления/.test(x)) && await p.evaluate(() => window.pwned === undefined));
    await p.click('#bClose'); if (await p.isVisible('#dClose')) await p.click('#dClose [value=drop]');
    await p.waitForSelector('#start:not([hidden])'); await p.fill('#paste', 'Дата поступления: 31.02.2026 <img src=x onerror="window.pwned=2"><script>window.pwned=3</script>'); await p.click('#bPaste'); await p.waitForSelector('#result:not([hidden])'); step('разметка в тексте карты показана как текст', (await txt(p, '#doc')).includes('<img src=x') && await n(p, '#doc img, #list img') === 0 && await p.evaluate(() => window.pwned === undefined));
    // ── Находки ревью безопасности ──
    const shut = async () => { if (await p.isVisible('#bClose')) { await p.click('#bClose'); if (await p.isVisible('#dClose')) await p.click('#dClose [value=drop]'); } await p.waitForSelector('#start:not([hidden])'); }, paste = async t => { await p.fill('#paste', t); await p.click('#bPaste'); await p.waitForSelector('#result:not([hidden])'); };
    await shut(); await p.click('[data-sample="0"]'); await p.waitForSelector('.f.sel1'); await p.click('.f.sel1 [data-act=ok]'); await p.click('.fh >> nth=0'); await p.click('.f.sel1 [data-act=no]'); await shut();
    step('«Отменить» исчезает вместе с картой', await n(p, '#toast button') === 0); await paste(samples[1].text); step('решения одной карты не попадают в другую', await n(p, '.f.ok') + await n(p, '.f.no') === 0);
    await shut(); await paste('Пациент: Петрова-Водкина Анна Ильинична\nДата поступления: 10.02.2026 09:00\n\nДневник 10.02.2026 09:00\nCPAP, PEEP 55, FiO2 0,25. Врач Петрова-Водкина А.И.\nДневник 11.02.2026 09:00\nCPAP, PEEP 55, FiO2 0,25. Врач Петрова-Водкина А.И.');
    const hy = (await readDocx((await dl(p, async () => { await p.click('#bReport'); await p.click('#bMake'); })).bytes, { JSZip })).text; step('двойная фамилия: отчёт собирается, фамилия скрыта', /PEEP 55/.test(hy) && !/Водкин/.test(hy));
    const two = async () => { const l = await p.$$('.f[data-rule=VAL-01] .fh'); return l; }; const vv = await two(); if (vv.length >= 2) { await vv[1].click(); await p.click('#bEdit'); await p.click('.f.sel1 .q >> nth=0'); step('в правке «показать» выделяет место именно этого замечания', await p.$eval('#area', a => a.value.slice(0, a.selectionStart).includes('11.02.2026 09:00'))); await p.click('#bCancel'); } else step('два одинаковых замечания в разных записях', false, vv.length);
    await p.click('#bEdit'); await p.$eval('#area', a => { a.value = a.value.replace('FiO2 0,25', 'FiO2 0,30'); }); await p.click('#bClose'); step('закрытие во время правки спрашивает', await p.isVisible('#dClose')); await p.click('#dClose [value=cancel]');
    const ew = await dl(p, () => p.click('#bSave')); step('сохранение во время правки сохраняет новый текст', JSON.parse(Buffer.from(ew.bytes).toString()).text.includes('FiO2 0,30'));
    await p.click('#bEdit'); await p.$eval('#area', a => { a.value += ' ДОПИСАНО'; }); await p.click('#bCancel'); await p.click('#toast button'); step('отброшенную правку можно вернуть', await p.isVisible('#area') && (await p.$eval('#area', a => a.value)).includes('ДОПИСАНО')); await p.click('#bCancel');
    await p.focus('[data-status=todo]'); await p.keyboard.press('Enter'); step('фокус клавиатуры остаётся на фильтре', await p.evaluate(() => document.activeElement.dataset.status) === 'todo');
    await p.click('#bReport'); await p.uncheck('#mask'); await p.keyboard.press('Escape'); await shut();
    await p.evaluate(() => { const F = (t, name, ms) => { const x = new File([t], name); if (ms) x.arrayBuffer = () => new Promise(r => setTimeout(() => r(new TextEncoder().encode(t).buffer), ms)); return x; }, drop = x => { const e = new Event('drop', { bubbles: true, cancelable: true }); e.dataTransfer = { files: [x] }; window.dispatchEvent(e); }; drop(F('Дата поступления: 01.01.2026 МЕДЛЕННАЯ', 'a.txt', 700)); setTimeout(() => drop(F('Дата поступления: 02.01.2026 БЫСТРАЯ', 'b.txt')), 60); });
    await p.waitForSelector('#result:not([hidden])'); await p.waitForTimeout(900); step('поздно прочитанный файл не заменяет открытую карту', /БЫСТРАЯ/.test(await txt(p, '#doc')) && !/МЕДЛЕННАЯ/.test(await txt(p, '#doc')));
    await p.click('#bReport'); step('скрытие личных данных включено заново для каждой карты', await p.isChecked('#mask')); await p.keyboard.press('Escape');
    await p.click('#bAbout'); step('справка: правила и акты с редакциями', /78 правил/.test(await txt(p, '#dAbout')) && (await get(p, '#aActs p')).length >= 9); await p.keyboard.press('Escape');

    const m = await open({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }), wide = () => m.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    step('телефон: начальный экран без горизонтальной прокрутки', await wide() <= 0, await wide()); await m.tap('[data-sample="0"]'); await m.waitForSelector('#result:not([hidden])');
    step('телефон: видны замечания, документ на второй вкладке', await m.isVisible('#list') && !(await m.isVisible('#doc')) && await wide() <= 0, await wide()); await m.tap('.fh >> nth=0'); await m.tap('.q >> nth=0'); await m.waitForTimeout(200);
    step('телефон: переход к месту в документе и кнопка возврата', await m.isVisible('#doc') && await m.isVisible('#back') && await m.evaluate(() => [...document.querySelectorAll('mark.cur')].some(x => { const r = x.getBoundingClientRect(); return r.top > 60 && r.bottom < innerHeight; })) && await wide() <= 0);
    await m.tap('#back'); await m.waitForTimeout(100); step('телефон: возврат к тому же замечанию', await m.isVisible('.f.sel1 [data-act=ok]')); await m.tap('.f.sel1 [data-act=ok]'); step('телефон: решение принимается', await n(m, '.f.ok') === 1);
    const small = await m.$$eval('button', l => l.filter(x => x.offsetParent && !x.classList.contains('lnk') && x.getBoundingClientRect().height < 34).map(x => x.textContent)); step('телефон: кнопки не меньше 34 px', !small.length, small);
    step('ни одного сетевого запроса и ни одной ошибки в консоли', !errs.length, errs.slice(0, 5));
  } catch (e) { step('сценарий прерван: ' + e.message.split('\n')[0], false); } finally { await b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(`Итог: ${res.filter(Boolean).length} из ${res.length}`); process.exit(res.every(Boolean) ? 0 : 1);
})();
