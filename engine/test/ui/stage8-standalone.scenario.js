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
    step('один файл: 9 синтетических примеров в списке', n === 9);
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
  } finally { await b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  const ok = res.filter(Boolean).length; console.log(`этап 8, один файл для приёмки: ${ok}/${res.length}`); process.exit(ok === res.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
