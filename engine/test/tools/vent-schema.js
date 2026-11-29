// Предложение схемы stage8-vent-observation-0.1 (ЧЕРНОВИК, docs/stage8/fio2-vent-schema-proposal.md). Не подключено к движку и словарю.
'use strict';
const MODES = ['CPAP', 'NIPPV', 'SIMV', 'HFOV', 'spontaneous_O2', 'other'];
const ISO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?([+-])(\d{2}):(\d{2})$/;
/** Календарная проверка ISO-строки со смещением: месяц, число (с високосным годом), часы, минуты, секунды, смещение. */
function validIso(str) {
  const m = typeof str === 'string' && ISO.exec(str);
  if (!m) return false;
  const [y, mo, d, h, mi, se, , oh, om] = [m[1], m[2], m[3], m[4], m[5], m[6] === undefined ? 0 : m[6], m[7], m[8], m[9]].map(Number);
  if (mo < 1 || mo > 12) return false;
  if (d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) return false;
  if (h > 23 || mi > 59 || se > 59) return false;
  return oh <= 14 && om <= 59 && !(oh === 14 && om > 0);
}
/** Цитата привязана к тексту: целочисленный start ≥ 0 и text.slice(start, start+len) === fragment. Текст обязателен. */
function checkCite(c, text, label, e) {
  if (!c || typeof c.fragment !== 'string' || !c.fragment) { e.push(label + ': нужен fragment'); return; }
  if (typeof text !== 'string') { e.push(label + ': не передан текст истории — цитату проверить нельзя'); return; }
  if (!Number.isInteger(c.start) || c.start < 0) { e.push(label + ': start — целое число ≥ 0'); return; }
  if (text.slice(c.start, c.start + c.fragment.length) !== c.fragment) e.push(label + ': цитаты нет в тексте по смещению start');
}
const NUM = ['fio2_fraction', 'pip_cmh2o', 'peep_cmh2o', 'rate_per_min'];
/** Возвращает список ошибок (пустой — элемент допустим). text — полный текст истории (для проверки цитаты). */
function validate(o, text) {
  const e = [];
  if (!o || typeof o !== 'object') return ['не объект'];
  if (o.kind !== 'observation') e.push('kind должен быть observation');
  if (!validIso(o.observed_at)) e.push('observed_at: нужна существующая дата и время ISO со смещением');
  if (!['event_time', 'record_time', 'unknown'].includes(o.time_basis)) e.push('time_basis: event_time | record_time | unknown');
  if (o.mode !== undefined && !MODES.includes(o.mode)) e.push('mode вне перечня (неизвестный режим: mode=other + mode_raw)');
  if (o.mode === 'other' && (typeof o.mode_raw !== 'string' || !o.mode_raw.trim())) e.push('mode_raw: для mode=other нужен исходный текст режима');
  if (o.mode !== 'other' && o.mode_raw !== undefined) e.push('mode_raw допустим только при mode=other');
  if (o.time_basis === 'event_time') {
    checkCite(o.time_confirmation, text, 'time_confirmation', e);
    if (o.time_confirmation && (typeof o.time_confirmation.basis !== 'string' || !o.time_confirmation.basis.trim())) e.push('time_confirmation: нужно основание (basis)');
  }
  else if (o.time_confirmation !== undefined) e.push('time_confirmation допустимо только при time_basis=event_time');
  for (const k of NUM) if (o[k] !== undefined && (typeof o[k] !== 'number' || !isFinite(o[k]))) e.push(k + ': не число');
  if (typeof o.fio2_fraction === 'number' && (o.fio2_fraction < 0.21 || o.fio2_fraction > 1)) e.push('fio2_fraction: доля 0,21–1,0 (процент приводится при разборе)');
  for (const k of ['pip_cmh2o', 'peep_cmh2o', 'rate_per_min']) if (typeof o[k] === 'number' && o[k] < 0) e.push(k + ': отрицательное');
  if (!NUM.some(k => o[k] !== undefined) && o.mode === undefined) e.push('нет ни одного параметра');
  const s = o.source;
  if (!s || !['table', 'text'].includes(s.kind)) e.push('source: нужны kind (table|text) и fragment');
  else checkCite(s, text, 'source', e);
  return e;
}
/** Приведение FiO2 из текста. Возвращает {fraction}|{warning}. Без явной единицы — предупреждение, не значение. */
function parseFio2(raw) {
  const m = /^\s*(?:FiO2\s*)?(\d+(?:[.,]\d+)?)\s*(%|доля)?\s*$/i.exec(String(raw));
  if (!m) return { warning: 'не разобрано: ' + raw };
  const v = parseFloat(m[1].replace(',', '.')), u = m[2] && m[2].toLowerCase();
  if (u === '%') return v >= 21 && v <= 100 ? { fraction: v / 100 } : { warning: 'процент вне 21–100: ' + raw };
  if (u === 'доля') return v >= 0.21 && v <= 1 ? { fraction: v } : { warning: 'доля вне 0,21–1,0: ' + raw };
  if (/FiO2/i.test(String(raw)) && v >= 0.21 && v <= 1) return { fraction: v };
  return { warning: 'неоднозначная единица: ' + raw };
}
module.exports = { validate, parseFio2, MODES };
