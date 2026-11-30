// Этап 8 — браузер: событие без определённого времени показано отдельным предупреждением, а не как «документ прочитан
// не полностью». Только синтетические данные.
'use strict';
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const URL = 'file://' + path.resolve(__dirname, '..', '..', 'expert.html');
const res = []; const step = (n, ok) => { res.push(ok); console.log((ok ? 'ok   ' : 'FAIL ') + n); };
(async () => {
  const b = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, process.env.CHROME ? { executablePath: process.env.CHROME } : {}));
  try {
    const p = await b.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.route('**/*', r => /^(file|blob|data):/.test(r.request().url()) ? r.continue() : (errs.push('СЕТЬ'), r.abort()));
    await p.goto(URL);
    await p.fill('#text', '04.03.2026 08:00 — посев крови взят. 04.03.2026 10:00 — антибиотики отменены вчера.');
    await p.check('#synth'); await p.fill('#tz', '+05:00'); await p.check('.prot[value="Сепсис"]'); await p.click('#go');
    await p.waitForSelector('[data-test="time-warnings"]', { state: 'attached' });
    const t = await p.$eval('[data-test="time-warnings"]', e => e.textContent);
    step('предупреждение о событии без времени показано', /антибиотики отменены вчера/.test(t));
    const inc = await p.$$eval('#docxwarn .warnbox', els => els.map(e => e.textContent).filter(x => /не прочитана/.test(x)));
    step('не показано как «часть документа не прочитана»', inc.length === 0);
    step('без ошибок страницы и сетевых обращений', errs.length === 0);
    // без события с неоднозначным временем — предупреждения нет
    await p.goto(URL);
    await p.fill('#text', '04.03.2026 08:00 — посев крови взят. 04.03.2026 10:00 — антибиотики отменены.');
    await p.check('#synth'); await p.fill('#tz', '+05:00'); await p.check('.prot[value="Сепсис"]'); await p.click('#go');
    await p.waitForSelector('#docxwarn', { state: 'attached' }); await p.waitForTimeout(200);
    step('без неоднозначного времени — предупреждения нет', !(await p.$('[data-test="time-warnings"]')));
  } finally { await b.close(); }
  const ok = res.filter(Boolean).length; console.log(`этап 8, время событий в браузере: ${ok}/${res.length}`); process.exit(ok === res.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
