// Приёмка 02.12: врач скачал только engine/expert.html — скрипты рядом не лежат, список синтетических примеров пуст.
// Проверка: (1) одиночный expert.html без соседних файлов воспроизводит дефект (контроль); (2) собранный один файл
// dist/antidefect-expert.html работает сам по себе из пустой папки: 9 примеров, извлечение, без ошибок и сети.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const res = []; const step = (n, ok) => { res.push(ok); console.log((ok ? 'ok   ' : 'FAIL ') + n); };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'antidefect-sa-'));
  fs.copyFileSync(path.join(ROOT, 'engine/expert.html'), path.join(dir, 'expert.html'));
  fs.copyFileSync(path.join(ROOT, 'dist/antidefect-expert.html'), path.join(dir, 'antidefect-expert.html'));
  const b = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, process.env.CHROME ? { executablePath: process.env.CHROME } : {}));
  try {
    const open = async f => {
      const p = await b.newPage(); const errs = [];
      p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await p.route('**/*', r => /^(file|blob|data):/.test(r.request().url()) ? r.continue() : (errs.push('СЕТЬ'), r.abort()));
      await p.goto('file://' + path.join(dir, f)); await p.waitForTimeout(200); return { p, errs };
    };
    const lone = await open('expert.html');
    step('контроль: одиночный expert.html без соседних файлов — примеров нет', (await lone.p.$$eval('#sample option', o => o.length)) === 1);
    const { p, errs } = await open('antidefect-expert.html');
    const n = await p.$$eval('#sample option', o => o.filter(x => x.value).length);
    step('один файл: 9 синтетических примеров пилота и примеры протоколов вне пилота в списке', n >= 10 && (await p.$$eval('#sample option', o => o.some(x => x.value === 'СИН-АСФ-01'))));
    const v = await p.$$eval('#sample option', o => o.filter(x => x.value)[0].value);
    await p.selectOption('#sample', v);
    step('пример загружается в поле текста', (await p.$eval('#text', e => e.value.length)) > 200);
    await p.check('#synth'); await p.fill('#tz', '+05:00'); await p.check('.prot[value="Сепсис"]'); await p.click('#go');
    await p.waitForTimeout(500);
    const tab2 = await p.evaluate(() => document.body.innerText);
    step('извлечение выполняется (шаг 2 показывает сведения)', /Масса|масса|Гестац|гестац/.test(tab2));
    step('без ошибок страницы и сетевых обращений', errs.length === 0);
    // 04.12: режим «реальная история» (разрешение владельца) — без выбора источника извлечение не запускается,
    // с выбором «реальная история» запускается без отметки «синтетический». Текст — синтетический пример.
    const r = await open('antidefect-expert.html');
    await r.p.selectOption('#sample', v); await r.p.check('.prot[value="Сепсис"]'); await r.p.click('#go');
    step('без выбора источника текста извлечение не запускается', /источник текста/.test(await r.p.textContent('#goerr')) && await r.p.isVisible('#s1'));
    await r.p.check('#real'); await r.p.click('#go'); await r.p.waitForTimeout(300);
    step('«реальная история»: извлечение запускается без отметки «синтетический»', !(await r.p.isChecked('#synth')) && /Найдено: \d+/.test(await r.p.textContent('#cnt')) && r.errs.length === 0);
    // 04.12: на экране 1 — все 29 протоколов РК по группам; у протокола без правил — «правила не подключены»,
    // и на экране карточек — пометка, что по нему проверка не выполнялась.
    const c = await open('antidefect-expert.html');
    step('экран 1: 29 протоколов в 9 группах, у каждого число правил или «не подключены»',
      (await c.p.$$eval('.prot', x => x.length)) === 29 && (await c.p.$$eval('fieldset.pg', x => x.length)) === 9 && (await c.p.$$eval('.pl [data-rules]', x => x.length)) === 29);
    const none = await c.p.$eval('.pl [data-rules="0"]', e => e.parentElement.querySelector('.prot').value);
    await c.p.selectOption('#sample', v); await c.p.check('#synth'); await c.p.check(`.prot[value="${none}"]`); await c.p.click('#go');
    await c.p.click('nav button[data-s="3"]');
    step('отмечен протокол без правил: на экране карточек пометка «не подключены — проверка не выполнялась»',
      /ещё не подключены — по ним проверка не выполнялась/.test(await c.p.textContent('#unconn3')) && c.errs.length === 0);
    // 04.12: протоколы «Асфиксия» и «Реанимация» (№180/2023): пример СИН-АСФ-01 отмечает оба протокола, извлечение, явное
    // подтверждение времени записи, завершение — карточки ASF-001–005 и REA-002/005 «соответствие»
    const a = await open('antidefect-expert.html');
    await a.p.selectOption('#sample', 'СИН-АСФ-01'); await a.p.check('#synth'); await a.p.click('#go');
    step('СИН-АСФ-01: отмечены «Асфиксия» и «Реанимация», извлечено время рождения и гипотермии',
      (await a.p.$$eval('.prot:checked', x => x.map(y => y.value).sort().join('|'))) === 'Асфиксия|Реанимация' && !!(await a.p.$('tr[data-field="birth_at"]')) && !!(await a.p.$('tr[data-field="hypothermia_started_at"]')));
    for (let g = 0; g < 80; g++) {
      for (const k of await a.p.$$eval('button[data-bulk]', bs => bs.filter(b => !b.disabled).map(b => b.dataset.bulk))) await a.p.click(`button[data-bulk="${k}"]`);
      const id = await a.p.evaluate(() => { const tr = [...document.querySelectorAll('tr[data-c]')].find(t => t.querySelector('.st').textContent === 'не подтверждено'); return tr ? tr.dataset.c : null; });
      if (!id) break;
      const R = `tr[data-c="${id}"]`;
      if (await a.p.$(R + ' [data-time-event]')) { await a.p.check(R + ' [data-time-event]'); await a.p.fill(R + ' [data-time-reason]', 'время события указано в записи (сценарий)'); }
      await a.p.click(R + ' button[data-act="ok"]');
    }
    await a.p.click('#fin'); await a.p.click('nav button[data-s="3"]');
    const lab = await a.p.$$eval('.card[data-rule]', cs => Object.fromEntries(cs.map(c => [c.dataset.rule, c.querySelector('[data-label]').dataset.label])));
    step('СИН-АСФ-01: ASF-001–005, REA-002, REA-005 — соответствие; ошибок страницы нет',
      ['ASF-001', 'ASF-002', 'ASF-003', 'ASF-004', 'ASF-005', 'REA-002', 'REA-005'].every(r => lab[r] === 'соответствие') && a.errs.length === 0);
    // 04.12: протоколы «Неонатальная желтуха» и «ГБН» (№92/2020): пример СИН-ГБН-01 — измерения билирубина подтверждаются
    // по каждому элементу (время записи), завершение — JAU-001–003 и GBN-001–005 «соответствие»
    const g = await open('antidefect-expert.html');
    await g.p.selectOption('#sample', 'СИН-ГБН-01'); await g.p.check('#synth'); await g.p.click('#go');
    step('СИН-ГБН-01: отмечены «Желтуха» и «ГБН», извлечены измерения билирубина и ОЗПК',
      (await g.p.$$eval('.prot:checked', x => x.map(y => y.value).sort().join('|'))) === 'ГБН|Желтуха' && !!(await g.p.$('tr[data-field="bilirubin_measurements"]')) && !!(await g.p.$('tr[data-field="exchange_transfusion_ended_at"]')));
    for (let k = 0; k < 80; k++) {
      for (const q of await g.p.$$eval('button[data-bulk]', bs => bs.filter(b => !b.disabled).map(b => b.dataset.bulk))) await g.p.click(`button[data-bulk="${q}"]`);
      const id = await g.p.evaluate(() => { const tr = [...document.querySelectorAll('tr[data-c]')].find(t => t.querySelector('.st').textContent === 'не подтверждено'); return tr ? tr.dataset.c : null; });
      if (!id) break;
      const R = `tr[data-c="${id}"]`;
      if (await g.p.$(R + ' [data-time-event]')) { await g.p.check(R + ' [data-time-event]'); await g.p.fill(R + ' [data-time-reason]', 'время события указано в записи (сценарий)'); }
      for (const e of await g.p.$$eval(R + ' [data-time-elem]', xs => xs.map(x => x.dataset.timeElem))) { const i = e.split(':')[1]; await g.p.check(`${R} [data-time-elem$=":${i}"]`); await g.p.fill(`${R} [data-time-elem-reason$=":${i}"]`, 'время забора указано в записи (сценарий)'); }
      await g.p.click(R + ' button[data-act="ok"]');
    }
    await g.p.click('#fin'); await g.p.click('nav button[data-s="3"]');
    const gl = await g.p.$$eval('.card[data-rule]', cs => Object.fromEntries(cs.map(c => [c.dataset.rule, c.querySelector('[data-label]').dataset.label])));
    step('СИН-ГБН-01: JAU-001–003, GBN-001–005 — соответствие; ошибок страницы нет',
      ['JAU-001', 'JAU-002', 'JAU-003', 'GBN-001', 'GBN-002', 'GBN-003', 'GBN-004', 'GBN-005'].every(r => gl[r] === 'соответствие') && g.errs.length === 0);
    // 04.12: «Энтеральное питание» (№177/2023) и «Парентеральное питание» (№185/2023): пример СИН-ПИТ-01 — сведения
    // без времени подтверждаются кнопкой группы; ENT-001 и PAR-001 «соответствие», PAR-002 неприменимо (31 нед) и скрыто
    const n2 = await open('antidefect-expert.html');
    await n2.p.selectOption('#sample', 'СИН-ПИТ-01'); await n2.p.check('#synth'); await n2.p.click('#go');
    for (let k = 0; k < 40; k++) {
      for (const q of await n2.p.$$eval('button[data-bulk]', bs => bs.filter(b => !b.disabled).map(b => b.dataset.bulk))) await n2.p.click(`button[data-bulk="${q}"]`);
      const id = await n2.p.evaluate(() => { const tr = [...document.querySelectorAll('tr[data-c]')].find(t => t.querySelector('.st').textContent === 'не подтверждено'); return tr ? tr.dataset.c : null; });
      if (!id) break;
      const R = `tr[data-c="${id}"]`;
      if (await n2.p.$(R + ' [data-time-event]')) { await n2.p.check(R + ' [data-time-event]'); await n2.p.fill(R + ' [data-time-reason]', 'время события указано в записи (сценарий)'); }
      await n2.p.click(R + ' button[data-act="ok"]');
    }
    await n2.p.click('#fin'); await n2.p.click('nav button[data-s="3"]');
    const nl = await n2.p.$$eval('.card[data-rule]', cs => Object.fromEntries(cs.map(c => [c.dataset.rule, c.querySelector('[data-label]').dataset.label])));
    step('СИН-ПИТ-01: отмечены оба протокола питания; ENT-001, PAR-001 — соответствие, карточки PAR-002 нет (неприменимо, скрыто); ошибок нет',
      (await n2.p.$$eval('.prot:checked', x => x.map(y => y.value).sort().join('|'))) === 'Парентеральное питание|Энтеральное питание' && nl['ENT-001'] === 'соответствие' && nl['PAR-001'] === 'соответствие' && !('PAR-002' in nl) && n2.errs.length === 0);
    // 04.12: «Препараты крови» и «Полицитемия» (№27/2017, старая редакция): СИН-КРВ-01 — TRF-001, TRF-002, POL-001 «соответствие»
    const k2 = await open('antidefect-expert.html');
    await k2.p.selectOption('#sample', 'СИН-КРВ-01'); await k2.p.check('#synth'); await k2.p.click('#go');
    for (let k = 0; k < 40; k++) {
      for (const q of await k2.p.$$eval('button[data-bulk]', bs => bs.filter(b => !b.disabled).map(b => b.dataset.bulk))) await k2.p.click(`button[data-bulk="${q}"]`);
      const id = await k2.p.evaluate(() => { const tr = [...document.querySelectorAll('tr[data-c]')].find(t => t.querySelector('.st').textContent === 'не подтверждено'); return tr ? tr.dataset.c : null; });
      if (!id) break;
      const R = `tr[data-c="${id}"]`;
      if (await k2.p.$(R + ' [data-time-event]')) { await k2.p.check(R + ' [data-time-event]'); await k2.p.fill(R + ' [data-time-reason]', 'время события указано в записи (сценарий)'); }
      await k2.p.click(R + ' button[data-act="ok"]');
    }
    await k2.p.click('#fin'); await k2.p.click('nav button[data-s="3"]');
    const kl = await k2.p.$$eval('.card[data-rule]', cs => Object.fromEntries(cs.map(c => [c.dataset.rule, c.querySelector('[data-label]').dataset.label])));
    step('СИН-КРВ-01: отмечены «Препараты крови» и «Полицитемия»; TRF-001, TRF-002, POL-001 — соответствие; ошибок нет',
      (await k2.p.$$eval('.prot:checked', x => x.map(y => y.value).sort().join('|'))) === 'Полицитемия|Препараты крови' && ['TRF-001', 'TRF-002', 'POL-001'].every(r => kl[r] === 'соответствие') && k2.errs.length === 0);
    // 04.12: «БЛД» (№210/2024) и «Ретинопатия» (№166/2022): СИН-БЛД-01 — BPD-001, BPD-002, ROP-001 «соответствие»
    const d2 = await open('antidefect-expert.html');
    await d2.p.selectOption('#sample', 'СИН-БЛД-01'); await d2.p.check('#synth'); await d2.p.click('#go');
    for (let k = 0; k < 40; k++) {
      for (const q of await d2.p.$$eval('button[data-bulk]', bs => bs.filter(b => !b.disabled).map(b => b.dataset.bulk))) await d2.p.click(`button[data-bulk="${q}"]`);
      const id = await d2.p.evaluate(() => { const tr = [...document.querySelectorAll('tr[data-c]')].find(t => t.querySelector('.st').textContent === 'не подтверждено'); return tr ? tr.dataset.c : null; });
      if (!id) break;
      const R = `tr[data-c="${id}"]`;
      if (await d2.p.$(R + ' [data-time-event]')) { await d2.p.check(R + ' [data-time-event]'); await d2.p.fill(R + ' [data-time-reason]', 'время события указано в записи (сценарий)'); }
      await d2.p.click(R + ' button[data-act="ok"]');
    }
    await d2.p.click('#fin'); await d2.p.click('nav button[data-s="3"]');
    const dl = await d2.p.$$eval('.card[data-rule]', cs => Object.fromEntries(cs.map(c => [c.dataset.rule, c.querySelector('[data-label]').dataset.label])));
    step('СИН-БЛД-01: отмечены «БЛД» и «Ретинопатия»; BPD-001, BPD-002, ROP-001 — соответствие; ошибок нет',
      (await d2.p.$$eval('.prot:checked', x => x.map(y => y.value).sort().join('|'))) === 'БЛД|Ретинопатия' && ['BPD-001', 'BPD-002', 'ROP-001'].every(r => dl[r] === 'соответствие') && d2.errs.length === 0);
    // 04.12: «ЦМВ» и «Диабетическая фетопатия» (№27/2017): СИН-ЦМВ-01 — измерения глюкозы подтверждаются по элементам;
    // CMV-001, CMV-002, DFP-001 «соответствие»
    const c2 = await open('antidefect-expert.html');
    await c2.p.selectOption('#sample', 'СИН-ЦМВ-01'); await c2.p.check('#synth'); await c2.p.click('#go');
    for (let k = 0; k < 40; k++) {
      for (const q of await c2.p.$$eval('button[data-bulk]', bs => bs.filter(b => !b.disabled).map(b => b.dataset.bulk))) await c2.p.click(`button[data-bulk="${q}"]`);
      const id = await c2.p.evaluate(() => { const tr = [...document.querySelectorAll('tr[data-c]')].find(t => t.querySelector('.st').textContent === 'не подтверждено'); return tr ? tr.dataset.c : null; });
      if (!id) break;
      const R = `tr[data-c="${id}"]`;
      if (await c2.p.$(R + ' [data-time-event]')) { await c2.p.check(R + ' [data-time-event]'); await c2.p.fill(R + ' [data-time-reason]', 'время события указано в записи (сценарий)'); }
      for (const e of await c2.p.$$eval(R + ' [data-time-elem]', xs => xs.map(x => x.dataset.timeElem))) { const i = e.split(':')[1]; await c2.p.check(`${R} [data-time-elem$=":${i}"]`); await c2.p.fill(`${R} [data-time-elem-reason$=":${i}"]`, 'время забора указано в записи (сценарий)'); }
      await c2.p.click(R + ' button[data-act="ok"]');
    }
    await c2.p.click('#fin'); await c2.p.click('nav button[data-s="3"]');
    const cl = await c2.p.$$eval('.card[data-rule]', cs => Object.fromEntries(cs.map(c => [c.dataset.rule, c.querySelector('[data-label]').dataset.label])));
    step('СИН-ЦМВ-01: отмечены «ЦМВ» и «Диабетическая фетопатия»; CMV-001, CMV-002, DFP-001 — соответствие; ошибок нет',
      (await c2.p.$$eval('.prot:checked', x => x.map(y => y.value).sort().join('|'))) === 'Диабетическая фетопатия|ЦМВ' && ['CMV-001', 'CMV-002', 'DFP-001'].every(r => cl[r] === 'соответствие') && c2.errs.length === 0);
    // сквозной прогон синтетического примера: извлечение, подтверждение (время записи — явно, по элементам), карточки
    const e2e = async (id, prots, ok) => {
      const x = await open('antidefect-expert.html');
      await x.p.selectOption('#sample', id); await x.p.check('#synth'); await x.p.click('#go');
      for (let k = 0; k < 40; k++) {
        for (const q of await x.p.$$eval('button[data-bulk]', bs => bs.filter(b => !b.disabled).map(b => b.dataset.bulk))) await x.p.click(`button[data-bulk="${q}"]`);
        const c = await x.p.evaluate(() => { const tr = [...document.querySelectorAll('tr[data-c]')].find(t => t.querySelector('.st').textContent === 'не подтверждено'); return tr ? tr.dataset.c : null; });
        if (!c) break;
        const R = `tr[data-c="${c}"]`;
        if (await x.p.$(R + ' [data-time-event]')) { await x.p.check(R + ' [data-time-event]'); await x.p.fill(R + ' [data-time-reason]', 'время события указано в записи (сценарий)'); }
        for (const e of await x.p.$$eval(R + ' [data-time-elem]', xs => xs.map(y => y.dataset.timeElem))) { const i = e.split(':')[1]; await x.p.check(`${R} [data-time-elem$=":${i}"]`); await x.p.fill(`${R} [data-time-elem-reason$=":${i}"]`, 'время указано в записи (сценарий)'); }
        await x.p.click(R + ' button[data-act="ok"]');
      }
      await x.p.click('#fin'); await x.p.click('nav button[data-s="3"]');
      const lb = await x.p.$$eval('.card[data-rule]', cs => Object.fromEntries(cs.map(c => [c.dataset.rule, c.querySelector('[data-label]').dataset.label])));
      return (await x.p.$$eval('.prot:checked', y => y.map(z => z.value).sort().join('|'))) === prots && ok.every(r => lb[r] === 'соответствие') && x.errs.length === 0;
    };
    // 04.12: «Гипераммониемия» (№220/2024), «Уход за маловесными» (№177/2023), «Пороки диафрагмы» (№231/2025)
    step('СИН-ГАМ-01: HAM-001, LBW-001 — соответствие; ошибок нет', await e2e('СИН-ГАМ-01', 'Гипераммониемия|Уход за маловесными', ['HAM-001', 'LBW-001']));
    step('СИН-ДГ-01: CDH-001 — соответствие (явно «без масочной вентиляции и CPAP»); ошибок нет', await e2e('СИН-ДГ-01', 'Пороки диафрагмы', ['CDH-001']));
    // 04.12: карточка правила вне пилота — реквизиты протокола, редакция, оговорки и неясности; у пилотных карточек их нет
    {
      const x = await open('antidefect-expert.html');
      await x.p.selectOption('#sample', 'СИН-КРВ-01'); await x.p.check('#synth'); await x.p.check('.prot[value="Сепсис"]'); await x.p.click('#go');
      await x.p.click('nav button[data-s="3"]'); await x.p.check('#showhidden');
      const info = await x.p.$$eval('[data-prot-info]', xs => Object.fromEntries(xs.map(y => [y.dataset.protInfo, y.textContent])));
      const pilot = await x.p.$$eval('.card[data-rule^="SEP-"] [data-prot-info]', xs => xs.length);
      step('карточка вне пилота: «Полицитемия — протокол №27 от 15.09.2017 · редакция: до 2018», оговорки; у пилотных — нет',
        /Полицитемия — протокол №27 от 15\.09\.2017 · редакция: редакция до 2018/.test(info['POL-001'] || '') && /Оговорка:/.test(info['POL-001'] || '') && pilot === 0 && x.errs.length === 0);
    }
    // 04.12: у протокола без правил — причина на экране 1 и на экране карточек
    {
      const x = await open('antidefect-expert.html');
      const r1 = await x.p.textContent('[data-noreason="krestcovookopchikovaya-teratoma"]');
      await x.p.selectOption('#sample', v); await x.p.check('#synth'); await x.p.check('.prot[value="Тератома"]'); await x.p.click('#go'); await x.p.click('nav button[data-s="3"]');
      step('протокол без правил: причина на экране 1 и на экране карточек («Тератома»)',
        /Почему нет правил: /.test(r1) && /требований, проверяемых по истории, нет/.test(await x.p.textContent('[data-noreason3="Тератома"]')) && x.errs.length === 0);
    }
  } finally { await b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  const ok = res.filter(Boolean).length; console.log(`этап 8, один файл для приёмки: ${ok}/${res.length}`); process.exit(ok === res.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
