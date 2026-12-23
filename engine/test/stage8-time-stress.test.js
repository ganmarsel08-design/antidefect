// Этап 8: стресс-проверка времени события. Каждая запись «ДАТА ВРЕМЯ — событие.» из синтетических историй этапа 7
// дописывается своим временем («в 07:15»), «вчера» или временем в скобках «(в 07:15)». Ожидание для каждого поля
// времени: время записи не выдаётся за время события молча — поле получает своё время, либо не выдаётся,
// но тогда врач видит предупреждение. Только синтетические данные.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const G = require('./fixtures/stage7/stage7-extraction-gold.json');
const ex = t => X.extract(t, { tz: '+05:00' });
const vals = r => r.candidates.flatMap(c => (c.time_basis_items || [{ value: c.value, time_basis: c.time_basis }]).map(i => [c.field, JSON.stringify(i.value), i.time_basis]));

function stress() {
  const RE = /(\d\d\.\d\d\.\d{4}) (\d\d:\d\d) — ([^.;]+?)\./g, seen = new Set(), issues = []; let checked = 0;
  for (const h of G.histories) {
    let m; RE.lastIndex = 0;
    while ((m = RE.exec(h.text))) {
      const [, d, t, ph] = m; if (seen.has(ph)) continue; seen.add(ph);
      const hdr = `${d.split('.').reverse().join('-')}T${t}`;
      const f0 = new Set(vals(ex(`${d} ${t} — ${ph}.`)).filter(v => v[1].includes(hdr)).map(v => v[0]));
      if (!f0.size) continue;
      const other = t === '07:15' ? '06:45' : '07:15';
      for (const txt of [`${d} ${t} — ${ph} в ${other}.`, `${d} ${t} — ${ph} вчера.`, `${d} ${t} — ${ph} (в ${other}).`]) {
        const r = ex(txt), v = vals(r);
        const warned = r.warnings.some(w => /неоднозначн/.test(w));
        for (const f of f0) {
          checked++;
          if (v.some(x => x[0] === f && x[1].includes(hdr))) issues.push(`время записи оставлено: ${f} | ${txt}`);
          else if (!v.some(x => x[0] === f) && !warned) issues.push(`молча пропущено: ${f} | ${txt}`);
        }
      }
    }
  }
  return { checked, issues };
}

test('стресс: ни время записи вместо своего времени, ни молчаливый пропуск (все события синтетических историй)', () => {
  const { checked, issues } = stress();
  assert.ok(checked >= 100, 'проверено слишком мало сочетаний: ' + checked);
  assert.deepEqual(issues, []);
});

test('«антибиотики отменены вчера» — не 10:00 и не молча: предупреждение', () => {
  const r = ex('04.03.2026 10:00 — антибиотики отменены вчера.');
  assert.equal(r.candidates.find(c => c.field === 'antibiotics_stopped_at'), undefined);
  assert.ok(r.warnings.some(w => /найдено событие/.test(w) && w.includes('антибиотики отменены вчера')));
});

test('«диагноз НЭК подтверждён в 07:15» при записи 14:00 (намного раньше) — дата не угадывается, предупреждение', () => {
  const r = ex('13.04.2026 14:00 — диагноз НЭК 2а подтверждён в 07:15.');
  assert.equal(r.candidates.find(c => c.field === 'nec_confirmed_at'), undefined);
  assert.ok(r.warnings.some(w => /найдено событие/.test(w)));
});

test('скобка со временем в конце предложения — время записи не подставлено', () => {
  const r = ex('18.05.2026 22:00 — клиническое ухудшение: нарастание вздутия, апноэ (в 07:15).');
  const c = r.candidates.find(x => x.field === 'deterioration_at');
  assert.ok(!c || !JSON.stringify(c.value).includes('T22:00'));
  assert.ok(r.warnings.some(w => /неоднозначн/.test(w)));
});

test('консультация хирурга: скобка со временем в заключении — время записи не подставлено, предупреждение', () => {
  const r = ex('13.04.2026 15:00 — очная консультация детского хирурга: оперативное лечение не показано (в 07:15).');
  const c = r.candidates.find(x => x.field === 'surgeon_consult_at');
  assert.equal(c, undefined);
  assert.ok(r.warnings.some(w => /найдено событие/.test(w)));
  // без скобки — время записи, как прежде (document_time, требует подтверждения)
  const r0 = ex('13.04.2026 15:00 — очная консультация детского хирурга: оперативное лечение не показано.');
  assert.equal(r0.candidates.find(x => x.field === 'surgeon_consult_at').value, '2026-04-13T15:00+05:00');
});

test('чистые синтетические истории — новых предупреждений «найдено событие» нет', () => {
  for (const h of G.histories) assert.deepEqual(ex(h.text).warnings.filter(w => /найдено событие/.test(w)), [], h.id);
});
