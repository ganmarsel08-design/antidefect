// Этап 8, S8-4 (этап 3): ВЫГРУЗКА по новому контракту при ВРУЧНУЮ заданных действиях эксперта (fixtures/stage8/s84/expert-actions.json).
// Аналоги stage7-review № 1, 3, 4, 4 (в диагностике — № 1, 14–16). time-confirm-sim НЕ используется; цитата и основание в выгрузке сверяются с заданным действием.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../extract/extract.js');
const CB = require('../case-builder.js');
const V = require('../expert-view.js');
const RP = require('../expert-report.js');
const D = require('./tools/s84-diagnostics.js');
const R = require('./tools/s84-expert-driver.js');
const env = { RulesEngine: require('../rules-engine.js'), Derive: require('../derive.js'), db: require('../../rules/pilot-rules.json'), expertDecisions: require('../../rules/expert-decisions.json') };
const H = id => D.EX.histories.find(h => h.id === id);
const sessionOf = (text, id, warnings) => CB.createSession({ extraction: X.extract(text, { tz: '+05:00', documentId: id || 'тест', warnings }), actor: 'эксперт-тест' });
const escRe = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RP_esc = RP.esc;
/** Проверка «как врач» по заданным действиям; любая ошибка действия — провал теста. */
function expertReview(s, h) { const r = R.review(s, h, null); assert.deepEqual(r.errors, [], 'все заданные действия приняты водителем'); return r; }
/** Без явного подтверждения времени (путь этапа 7). */
function reviewPlain(s) {
  for (const it of s.items) if (CB.needsChoice(it.candidate)) CB.choose(s, it.candidate.id, 0);
  for (const it of s.items) if (it.status === CB.STATUS.NEW && !CB.needsTimeConfirm(it)) CB.confirm(s, it.candidate.id);
}
const report = (s, text, extra) => { const b = CB.build(s); return { b, html: RP.buildReport(Object.assign({ view: V.view(env, b, extra.protocols), built: b, journal: s.journal, documentId: 'тест', tz: '+05:00', text, comments: {}, justifications: {}, generatedAt: 'т' }, extra.o || {})) }; };
const actionFor = (h, field, index) => R.forHistory(h).actions.find(a => a.field === field && (index === undefined ? a.index === undefined : a.index === index));
const basisOf = (h, it, e) => { const a = actionFor(h, it.candidate.field, e ? e.index : undefined); assert.ok(a, 'есть заданное действие для ' + it.candidate.field); return a.basis; };

const TYPE = { document_time: 'время записи врача', unknown: 'время неизвестного типа', event_time: 'время события' }; // независимая копия подписей типа времени
/** Журнал по содержимому (не по длине JSON): для КАЖДОГО заданного действия — точное время, основание, тип, цитата; ничего лишнего. */
function assertJournalExact(s, h) {
  const acts = R.forHistory(h).actions, tc = s.journal.filter(j => j.time_confirmation);
  for (const a of acts) {
    const js = tc.filter(x => x.field === a.field); assert.equal(js.length, 1, a.field + ': ровно одна запись журнала');
    const j = js[0];
    if (a.index === undefined) {
      assert.equal(typeof j.time_confirmation, 'string', a.field + ': основание — строка');
      assert.equal(j.time_confirmation, a.basis, a.field + ': основание в журнале = заданное');
      if (/_at$/.test(a.field)) assert.equal(j.to, a.event_time, a.field + ': время в журнале = заданное время события');
      assert.ok(j.fragment.includes(a.event_quote) || a.event_quote.includes(j.fragment), a.field + ': цитата в журнале относится к заданной');
      assert.ok(Object.keys(TYPE).includes(j.time_basis), a.field + ': тип времени известен');
    } else {
      const e = j.time_confirmation.filter(x => x.index === a.index); assert.equal(e.length, 1, `${a.field} №${a.index + 1}: ровно одно подтверждение элемента`);
      assert.equal(e[0].at, a.event_time, `${a.field} №${a.index + 1}: время элемента = заданное`);
      assert.equal(e[0].reason, a.basis, `${a.field} №${a.index + 1}: основание элемента = заданное`);
    }
  }
  const n = tc.reduce((k, j) => k + (Array.isArray(j.time_confirmation) ? j.time_confirmation.length : 1), 0);
  assert.equal(n, acts.length, 'число подтверждений в журнале = число заданных действий');
}

/** Каждое рисковое время в выгрузке: точный тип, точная цитата из текста и ОСНОВАНИЕ ИЗ ЗАДАННОГО ДЕЙСТВИЯ (у списка — поэлементно); число строк = число действий. */
function assertTimeRows(s, html, h) {
  assertJournalExact(s, h);
  const text = h.text; let n = 0;
  const occ = f => (RP.occurrences(text, f) > 1 ? ` <b>\\(встречается в документе ${RP.occurrences(text, f)} раз — место однозначно не установлено\\)</b>` : '');
  for (const it of s.items) {
    if (!CB.needsTimeConfirm(it) || it.status === CB.STATUS.REJECTED) continue;
    const el = CB.riskyElems(it.candidate);
    if (el.length) for (const e of el) {
      assert.ok(text.includes(e.fragment), 'цитата элемента — точный фрагмент истории');
      const tb = CB.build(s).case.sources[it.candidate.field].time_basis_items.find(x => x.index === e.index).time_basis;
      assert.ok(TYPE[tb], 'известный тип времени элемента');
      const f = escRe(it.candidate.field);
      assert.match(html, new RegExp('<tr data-time-field="' + f + '"><td>' + f + ' №' + (e.index + 1) + '</td><td>' + escRe(TYPE[tb]) + '</td><td>«' + escRe(RP_esc(e.fragment)) + '»' + occ(e.fragment) + '</td><td>' + escRe(RP_esc(basisOf(h, it, e))) + '(?: — элемент №' + (e.index + 1) + ')?</td></tr>'), it.candidate.field + ' №' + (e.index + 1));
      n++;
    } else {
      const fr = it.choice ? it.choice.fragment : it.candidate.fragment, f = escRe(it.candidate.field);
      const j = s.journal.find(x => x.field === it.candidate.field && x.time_confirmation);
      assert.ok(text.includes(fr), 'цитата — точный фрагмент истории');
      assert.match(html, new RegExp('<tr data-time-field="' + f + '"><td>' + f + '</td><td>' + escRe(TYPE[j.time_basis]) + '</td><td>«' + escRe(RP_esc(fr)) + '»' + occ(fr) + '</td><td>' + escRe(RP_esc(basisOf(h, it, null))) + '</td></tr>'), it.candidate.field);
      n++;
    }
  }
  assert.equal(n, R.forHistory(h).actions.length, 'число строк времени в выгрузке = число заданных действий');
  assert.equal((html.match(/<tr data-time-field=/g) || []).length, n, 'в выгрузке нет лишних строк времени');
  assert.doesNotMatch(html, /НЕ ПОДТВЕРЖДЕНО/);
  assert.doesNotMatch(html, /основание отсутствует|цитата отсутствует/);
}
test('выгрузка и журнал ловят подмену времени, основания, типа и цитаты (08:00 → 14:00)', () => {
  const h = H('СИН-СЕП-01'), s = sessionOf(h.text, h.id); expertReview(s, h);
  const { html } = report(s, h.text, { protocols: ['Сепсис'] });
  assertTimeRows(s, html, h);
  const tamper = (fn, re) => { const s2 = sessionOf(h.text, h.id); expertReview(s2, h); fn(s2); assert.throws(() => assertTimeRows(s2, html, h), re); };
  tamper(s2 => { const j = s2.journal.find(x => x.field === 'blood_culture_drawn_at' && x.time_confirmation); j.to = j.to.replace('08:25', '14:25'); }, /время в журнале/);
  tamper(s2 => { const j = s2.journal.find(x => x.field === 'crp_samples' && x.time_confirmation); j.time_confirmation[1].at = j.time_confirmation[1].at.replace('05:00', '14:00'); }, /время элемента/);
  tamper(s2 => { const j = s2.journal.find(x => x.field === 'crp_samples' && x.time_confirmation); j.time_confirmation[0].reason += ' (чужое)'; }, /основание элемента/);
  tamper(s2 => { s2.journal.find(x => x.field === 'blood_culture_drawn_at' && x.time_confirmation).time_confirmation = 'другое основание'; }, /основание в журнале/);
  tamper(s2 => { s2.journal.push(Object.assign({}, s2.journal.find(x => x.field === 'blood_culture_drawn_at' && x.time_confirmation))); }, /ровно одна запись/);
  // подмена типа или цитаты в самой выгрузке
  assert.throws(() => assertTimeRows(s, html.replace(/(<tr data-time-field="blood_culture_drawn_at"><td>blood_culture_drawn_at<\/td><td>)[^<]+/, '$1время события'), h));
  assert.throws(() => assertTimeRows(s, html.replace('03.07.2026 08:25 — кровь на посев взята', '03.07.2026 14:25 — кровь на посев взята'), h));
  assert.throws(() => assertTimeRows(s, html.replace('<tr data-time-field="blood_culture_drawn_at">', '<tr data-time-field="blood_culture_drawn_at"><td>x</td></tr><tr data-time-field="blood_culture_drawn_at">'), h));
});

test('№14 (stage7-review 3): «все сведения решены» ≠ «документ прочитан полностью» — с явным подтверждением времени', () => {
  const h = H('СИН-СЕП-01'), text = h.text;
  const s = sessionOf(text, h.id, ['не прочитано: надпись (текстовое поле) — 1 шт.']); expertReview(s, h);
  const { b, html } = report(s, text, { protocols: ['Сепсис'], o: { sourceWarnings: ['не прочитано: надпись (текстовое поле) — 1 шт.'] } });
  assert.deepEqual(RP.auditState(b), { review_complete: true, source_complete: false, full: false });
  assert.match(html, /ИСХОДНЫЙ ДОКУМЕНТ ПРОЧИТАН НЕ ПОЛНОСТЬЮ: не прочитано: надпись/);
  assert.doesNotMatch(html, /исходный документ прочитан полностью/);
  assertTimeRows(s, html, h);
  const s2 = sessionOf(text, h.id); expertReview(s2, h);
  assert.equal(RP.auditState(CB.build(s2)).full, true);
});

test('№14: без явного подтверждения времени проверка не завершена, выгрузка закрыта, в черновике — «НЕ ПОДТВЕРЖДЕНО» с цитатой', () => {
  const h = H('СИН-СЕП-01'), text = h.text;
  const s = sessionOf(text, h.id); reviewPlain(s);
  const { b, html } = report(s, text, { protocols: ['Сепсис'] });
  assert.equal(RP.auditState(b).review_complete, false);
  assert.equal(RP.exportState(b, CB.fingerprint(b), true, CB.fingerprint).allowed, false);
  assert.match(html, /Решение есть не по всем сведениям/);
  for (const u of b.completeness.time_unconfirmed) {
    if (u.elements.length) { for (const e of u.elements) { assert.ok(text.includes(e.fragment));
      assert.match(html, new RegExp('<td>' + escRe(u.field) + ' №' + (e.index + 1) + '</td><td>[^<]+</td><td>«' + escRe(RP_esc(e.fragment)) + '».*?</td><td><b>НЕ ПОДТВЕРЖДЕНО')); } continue; }
    assert.ok(text.includes(u.fragment));
    assert.match(html, new RegExp('<td>' + escRe(u.field) + '</td><td>[^<]+</td><td>«' + escRe(RP_esc(u.fragment)) + '».*?</td><td><b>НЕ ПОДТВЕРЖДЕНО врачом как время события — в расчёт не передано</b>'), u.field);
  }
  assert.ok(b.completeness.time_unconfirmed.some(u => u.field === 'blood_culture_drawn_at'));
  assert.ok(b.completeness.time_unconfirmed.some(u => u.field === 'crp_samples' && u.elements.length === 2), 'список — поэлементно');
});

test('№14: статус, выставленный в обход подтверждения, не делает проверку завершённой и не открывает выгрузку', () => {
  const h = H('СИН-СЕП-01'), text = h.text;
  const s = sessionOf(text, h.id); expertReview(s, h);
  const it = s.items.find(i => i.candidate.field === 'blood_culture_drawn_at');
  it.time_confirmation = null;                 // обход: статус OK, подтверждения нет
  const { b, html } = report(s, text, { protocols: ['Сепсис'] });
  assert.equal(it.status, CB.STATUS.OK);
  assert.equal(b.completeness.complete, false);
  assert.ok(!('blood_culture_drawn_at' in b.case.data));
  assert.equal(RP.exportState(b, CB.fingerprint(b), true, CB.fingerprint).allowed, false);
  assert.match(html, /data-time-field="blood_culture_drawn_at" data-unconfirmed/);
});

test('№15 (stage7-review 4): выгрузка с обоснованием и фрагментом; время газов крови — поэлементно с цитатой и основанием', () => {
  const h = H('СИН-РДС-02'), text = h.text;
  const s = sessionOf(text, h.id); expertReview(s, h);
  const fr = RP.bindFragment(text, 'смеситель в родзале № 2 неисправен');
  const { b, html } = report(s, text, { protocols: ['РДС'], o: { justifications: { 'RDS-004': { text: 'Неисправность оборудования', fragment: fr, by: 'эксперт', at: 'т' } } } });
  assert.equal(b.completeness.complete, true);
  assert.match(html, new RegExp(`Неисправность оборудования.*Фрагмент истории \\(позиция ${fr.start}\\): «смеситель в родзале № 2 неисправен»`, 's'));
  assert.match(html, /<td>RDS-004<\/td><td>предварительное отличие<\/td>/);
  assertTimeRows(s, html, h);
  assert.match(html, /data-time-field="blood_gases"/);
});

test('№16 (stage7-review 4): повторяющийся фрагмент — неоднозначность и в обосновании, и в цитате времени', () => {
  const h = H('СИН-НЭК-01'), text = h.text;
  const s = sessionOf(text, h.id); expertReview(s, h);
  const fr = RP.bindFragment(text, 'рентгенография в горизонтальном положении');
  const { b, html } = report(s, text, { protocols: ['НЭК'], o: { justifications: { 'NEC-006': { text: 'Контроль выполнен', fragment: fr, by: 'эксперт', at: 'т' } } } });
  assert.equal(b.completeness.complete, true);
  assert.match(html, /Контроль выполнен.*встречается в документе 3 раз/s);
  assertTimeRows(s, html, h);
  // цитата времени, встречающаяся в тексте несколько раз, помечается как неоднозначная
  for (const it of s.items) for (const e of CB.riskyElems(it.candidate)) if (RP.occurrences(text, e.fragment) > 1)
    assert.match(html, new RegExp('«' + escRe(RP_esc(e.fragment)) + '» <b>\\(встречается в документе'));
});

test('№1 (stage7-review 1): полная проверка по заданным действиям → расчёт → изменение дозы → запрет → пересчёт → разрешено с новым результатом', () => {
  const h = H('СИН-РДС-01'), s = sessionOf(h.text, h.id); expertReview(s, h);
  let b = CB.build(s);
  assert.deepEqual(RP.exportState(b, null, false, CB.fingerprint).reasons, ['проверка правил не выполнялась']);
  let view = V.view(env, b, ['РДС']); let fp = CB.fingerprint(b);
  assert.equal(RP.exportState(b, fp, true, CB.fingerprint).allowed, true);
  assert.equal(view.rules.find(r => r.rule_id === 'RDS-009').label, 'соответствие');
  CB.edit(s, s.items.find(i => i.candidate.field === 'surfactant_initial_dose_mg_kg').candidate.id, 100, { reason: 'синтетическая правка дозы для проверки устаревания' });
  b = CB.build(s);
  const e = RP.exportState(b, fp, true, CB.fingerprint);
  assert.equal(e.allowed, false);
  assert.match(e.reasons.join(), /изменены после последнего расчёта/);
  view = V.view(env, b, ['РДС']); fp = CB.fingerprint(b);
  assert.equal(RP.exportState(b, fp, true, CB.fingerprint).allowed, true);
  assert.equal(view.rules.find(r => r.rule_id === 'RDS-009').label, 'неоднозначность');
});

test('№1: выгрузка запрещена, пока не по всем сведениям есть решение (без действий эксперта)', () => {
  const h = H('СИН-РДС-01'), s = sessionOf(h.text, h.id), b = CB.build(s);
  assert.match(RP.exportState(b, CB.fingerprint(b), true, CB.fingerprint).reasons.join(), /не по всем сведениям/);
});
