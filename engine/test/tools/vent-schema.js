// Предложение схемы stage8-vent-observation-0.1 (ЧЕРНОВИК, docs/stage8/fio2-vent-schema-proposal.md). Не подключено к движку и словарю.
// Два слоя: validateRaw — сырое наблюдение как извлечено (время НЕ подтверждено); validateConfirmed — наблюдение, время которого
// врач подтвердил поэлементно (цитата события + основание) и которое можно использовать как время события.
'use strict';
const MODES = ['CPAP', 'NIPPV', 'SIMV', 'HFOV', 'spontaneous_O2', 'other'];
const ISO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?([+-])(\d{2}):(\d{2})$/;
const NUM = ['fio2_fraction', 'pip_cmh2o', 'peep_cmh2o', 'rate_per_min'];
const leap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/** Календарная проверка ISO-строки со смещением: месяц 1–12, число по месяцу и високосности, часы 0–23, минуты/секунды 0–59, смещение до ±14:00 (минуты 0–59). */
function validIso(s) {
  const m = typeof s === 'string' && ISO.exec(s); if (!m) return false;
  const [y, mo, d, h, mi, se, , oh, om] = [+m[1], +m[2], +m[3], +m[4], +m[5], m[6] === undefined ? 0 : +m[6], m[7], +m[8], +m[9]];
  const dim = [31, leap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= dim && h <= 23 && mi <= 59 && se <= 59 && oh <= 14 && om <= 59 && !(oh === 14 && om > 0);
}
const isInt = n => typeof n === 'number' && Number.isInteger(n) && n >= 0;
/** Сырое наблюдение. text обязателен: без текста цитату проверить нельзя — отказ. */
function validateRaw(o, text) {
  const e = [];
  if (typeof text !== 'string' || !text) return ['text: нужен полный текст истории для проверки цитаты'];
  if (!o || typeof o !== 'object') return ['не объект'];
  if (o.kind !== 'observation') e.push('kind должен быть observation');
  if (!validIso(o.observed_at)) e.push('observed_at: нужна существующая календарная дата и время ISO со смещением');
  if (!['event_time', 'record_time', 'unknown'].includes(o.time_basis)) e.push('time_basis: event_time | record_time | unknown');
  if (o.mode !== undefined && !MODES.includes(o.mode)) e.push('mode вне перечня (неизвестный режим сохраняется как mode: other + mode_raw)');
  if (o.mode === 'other' && (typeof o.mode_raw !== 'string' || !o.mode_raw.trim())) e.push('mode other: нужен mode_raw — исходная формулировка');
  if (o.mode !== 'other' && o.mode_raw !== undefined) e.push('mode_raw допустим только при mode other');
  for (const k of NUM) if (o[k] !== undefined && (typeof o[k] !== 'number' || !isFinite(o[k]))) e.push(k + ': не число');
  if (typeof o.fio2_fraction === 'number' && (o.fio2_fraction < 0.21 || o.fio2_fraction > 1)) e.push('fio2_fraction: доля 0,21–1,0 (процент приводится при разборе)');
  for (const k of ['pip_cmh2o', 'peep_cmh2o', 'rate_per_min']) if (typeof o[k] === 'number' && o[k] < 0) e.push(k + ': отрицательное');
  if (!NUM.some(k => o[k] !== undefined) && o.mode === undefined) e.push('нет ни одного параметра');
  const s = o.source;
  if (!s || !['table', 'text'].includes(s.kind) || typeof s.fragment !== 'string' || !s.fragment) e.push('source: нужны kind и fragment');
  else if (!isInt(s.start)) e.push('source.start: нужен целый неотрицательный offset');
  else if (text.slice(s.start, s.start + s.fragment.length) !== s.fragment) e.push('source: по offset ' + s.start + ' в тексте другой фрагмент (цитата не на своём месте)');
  if (o.time_confirmation !== undefined) e.push('в сыром наблюдении нет time_confirmation — подтверждение времени только в подтверждённом слое');
  return e;
}
/** Подтверждённое наблюдение: сырое + поэлементное подтверждение времени события (цитата события в тексте, относится к фрагменту источника, и основание). */
function validateConfirmed(o, text) {
  const raw = Object.assign({}, o); const tc = raw.time_confirmation; delete raw.time_confirmation;
  const e = validateRaw(raw, text);
  if (e.length === 1 && e[0].startsWith('text:')) return e;
  if (!tc || typeof tc !== 'object') { e.push('time_confirmation: время события не подтверждено поэлементно'); return e; }
  if (tc.time_is_event !== true) e.push('time_confirmation.time_is_event: нужно явное true');
  if (typeof tc.event_quote !== 'string' || !tc.event_quote.trim()) e.push('time_confirmation.event_quote: нужна цитата события');
  else if (!text.includes(tc.event_quote)) e.push('time_confirmation.event_quote: цитаты нет в тексте');
  else if (isInt(o.source && o.source.start)) {
    // цитата события должна быть в той же строке истории, что и фрагмент источника (строка — между переводами строки)
    const a = text.lastIndexOf('\n', o.source.start) + 1, b0 = text.indexOf('\n', o.source.start), line = text.slice(a, b0 < 0 ? text.length : b0);
    if (!line.includes(tc.event_quote)) e.push('time_confirmation.event_quote: цитата не относится к строке фрагмента источника');
  }
  if (typeof tc.basis_reason !== 'string' || !tc.basis_reason.trim()) e.push('time_confirmation.basis_reason: нужно основание');
  return e;
}
/** Приведение FiO2 из текста. Без округления: 30,5 % → 0,305. Без явной единицы — предупреждение, не значение. */
const clean = x => Number(x.toPrecision(12));   // только убирает артефакт двоичной дроби (0,30000000000000004), значение не меняет
function parseFio2(raw) {
  const m = /^\s*(?:FiO2\s*)?(\d+(?:[.,]\d+)?)\s*(%|доля)?\s*$/i.exec(String(raw));
  if (!m) return { warning: 'не разобрано: ' + raw };
  const v = parseFloat(m[1].replace(',', '.')), u = m[2] && m[2].toLowerCase();
  if (u === '%') return v >= 21 && v <= 100 ? { fraction: clean(v / 100) } : { warning: 'процент вне 21–100: ' + raw };
  if (u === 'доля') return v >= 0.21 && v <= 1 ? { fraction: v } : { warning: 'доля вне 0,21–1,0: ' + raw };
  if (/FiO2/i.test(String(raw)) && v >= 0.21 && v <= 1) return { fraction: v };
  return { warning: 'неоднозначная единица: ' + raw };
}
/** Режим: известный — как есть; иначе other + исходная формулировка (не угадываем). */
function normalizeMode(raw) {
  const r = String(raw).trim(); const hit = MODES.find(x => x !== 'other' && x.toLowerCase() === r.toLowerCase());
  return hit ? { mode: hit } : { mode: 'other', mode_raw: r };
}
module.exports = { validateRaw, validateConfirmed, validIso, parseFio2, normalizeMode, MODES };
