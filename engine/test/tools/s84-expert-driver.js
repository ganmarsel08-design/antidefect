// Этап 8, S8-4: водитель ВРУЧНУЮ заданных синтетических действий эксперта (fixtures/stage8/s84/expert-actions.json).
// Не использует эталон этапа 7 и не строит подтверждения из кандидатов: каждое действие несёт собственные цитату, время и основание,
// а водитель ПРОВЕРЯЕТ их по тексту истории и кандидату и только потом вызывает реальный API case-builder.
'use strict';
const fs = require('fs'), path = require('path');
const CB = require('../../case-builder.js');
const ACT = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures/stage8/s84/expert-actions.json'), 'utf8'));

const fragOf = (c, idx) => c.timeline ? c.timeline[idx].fragment.text : (c.alternatives ? c.alternatives[idx].fragments[0].text : (c.fragment || (c.fragments && c.fragments[0] && c.fragments[0].text) || ''));
/** Проверка действия: цитата есть в тексте и относится к этому элементу; время действия совпадает со временем элемента. Возвращает строку-причину отказа или null. */
function problem(a, h, c, elem) {
  if (!a || typeof a !== 'object') return 'нет действия';
  if (typeof a.event_quote !== 'string' || !a.event_quote.trim()) return 'не указана цитата события';
  if (!h.text.includes(a.event_quote)) return 'цитаты нет в тексте истории';
  const idx = a.index === undefined ? 0 : a.index;
  const frag = elem ? (elem.fragment || '') : fragOf(c, idx);
  if (!frag || !(frag.includes(a.event_quote) || a.event_quote.includes(frag))) return 'цитата не относится к этому элементу/сведению';
  if (typeof a.basis !== 'string' || !a.basis.trim()) return 'не указано основание';
  const at = elem ? elem.at : (c.timeline ? c.timeline[idx].at : c.value);
  if (a.event_time && at && a.event_time !== at) return `время действия ${a.event_time} не совпадает с временем элемента ${at}`;
  return null;
}
const forHistory = (h, variant) => ({
  actions: (ACT.histories[h.id] || []),
  choices: ((ACT.choices || {})[h.id] || []).filter(x => !x.variant || x.variant === variant),
});

/** Полная проверка «как врач», но каждое подтверждение времени — по заданному действию. Возвращает {errors, applied}. */
function review(s, h, variant, pick) {
  const { actions, choices } = forHistory(h, variant);
  const errors = [], applied = [];
  const opts = (a, it) => {
    const c = it.candidate, r = CB.riskyElems(c);
    if (r.length) {
      const mine = actions.filter(x => x.field === c.field);
      const items = [];
      for (const e of r) {
        const a1 = mine.find(x => x.index === e.index);
        const pr = problem(a1, h, c, e);
        if (pr) { errors.push(`${c.field} №${e.index + 1}: ${pr}`); continue; }
        items.push({ index: e.index, at: e.at, timeIsEvent: true, basisReason: a1.basis });
      }
      return items.length === r.length ? { items } : null;
    }
    const a1 = actions.find(x => x.field === c.field && x.index === undefined);
    const pr = problem(a1, h, c, null);
    if (pr) { errors.push(`${c.field}: ${pr}`); return null; }
    return { timeIsEvent: true, basisReason: a1.basis };
  };
  for (const it of s.items) if (CB.needsChoice(it.candidate)) {
    const ch = choices.find(x => x.field === it.candidate.field);
    if (ch) { const pr = problem(ch, h, it.candidate, null); if (pr) errors.push(`${ch.field} (выбор): ${pr}`); else { CB.choose(s, it.candidate.id, ch.index, { timeIsEvent: true, basisReason: ch.basis }); applied.push(ch.field); } }
    else CB.choose(s, it.candidate.id, pick || 0);
  }
  for (const it of s.items) if (it.candidate.critical && it.status === CB.STATUS.NEW) {
    if (CB.needsTimeConfirm(it)) { const o = opts(null, it); if (o) { CB.confirm(s, it.candidate.id, o); applied.push(it.candidate.field); } } else CB.confirm(s, it.candidate.id);
  }
  for (const g of [...new Set(s.items.map(i => i.candidate.group))]) CB.confirmGroup(s, g);
  for (const it of s.items) if (it.status === CB.STATUS.NEW && CB.needsTimeConfirm(it)) { const o = opts(null, it); if (o) { CB.confirm(s, it.candidate.id, o); applied.push(it.candidate.field); } }
  return { errors, applied };
}
module.exports = { ACT, problem, review, forHistory, fragOf };
