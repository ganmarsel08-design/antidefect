// Предложение схемы stage8-vent-observation-0.1 (ЧЕРНОВИК, docs/stage8/fio2-vent-schema-proposal.md). Не подключено к движку и словарю.
'use strict';
const MODES = ['CPAP', 'NIPPV', 'SIMV', 'HFOV', 'spontaneous_O2', 'other'];
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?[+-]\d{2}:\d{2}$/;
const NUM = ['fio2_fraction', 'pip_cmh2o', 'peep_cmh2o', 'rate_per_min'];
/** Возвращает список ошибок (пустой — элемент допустим). text — полный текст истории (для проверки цитаты). */
function validate(o, text) {
  const e = [];
  if (!o || typeof o !== 'object') return ['не объект'];
  if (o.kind !== 'observation') e.push('kind должен быть observation');
  if (typeof o.observed_at !== 'string' || !ISO.test(o.observed_at)) e.push('observed_at: нужна ISO-строка со смещением');
  if (!['event_time', 'record_time', 'unknown'].includes(o.time_basis)) e.push('time_basis: event_time | record_time | unknown');
  if (o.mode !== undefined && !MODES.includes(o.mode)) e.push('mode вне перечня');
  for (const k of NUM) if (o[k] !== undefined && (typeof o[k] !== 'number' || !isFinite(o[k]))) e.push(k + ': не число');
  if (typeof o.fio2_fraction === 'number' && (o.fio2_fraction < 0.21 || o.fio2_fraction > 1)) e.push('fio2_fraction: доля 0,21–1,0 (процент приводится при разборе)');
  for (const k of ['pip_cmh2o', 'peep_cmh2o', 'rate_per_min']) if (typeof o[k] === 'number' && o[k] < 0) e.push(k + ': отрицательное');
  if (!NUM.some(k => o[k] !== undefined) && o.mode === undefined) e.push('нет ни одного параметра');
  const s = o.source;
  if (!s || !['table', 'text'].includes(s.kind) || typeof s.fragment !== 'string' || !s.fragment) e.push('source: нужны kind и fragment');
  else if (typeof text === 'string' && !text.includes(s.fragment)) e.push('source.fragment: цитаты нет в тексте');
  return e;
}
/** Приведение FiO2 из текста. Возвращает {fraction}|{warning}. Без явной единицы — предупреждение, не значение. */
function parseFio2(raw) {
  const m = /^\s*(?:FiO2\s*)?(\d+(?:[.,]\d+)?)\s*(%|доля)?\s*$/i.exec(String(raw));
  if (!m) return { warning: 'не разобрано: ' + raw };
  const v = parseFloat(m[1].replace(',', '.')), u = m[2] && m[2].toLowerCase();
  if (u === '%') return v >= 21 && v <= 100 ? { fraction: Math.round(v) / 100 } : { warning: 'процент вне 21–100: ' + raw };
  if (u === 'доля') return v >= 0.21 && v <= 1 ? { fraction: v } : { warning: 'доля вне 0,21–1,0: ' + raw };
  if (/FiO2/i.test(String(raw)) && v >= 0.21 && v <= 1) return { fraction: v };
  return { warning: 'неоднозначная единица: ' + raw };
}
module.exports = { validate, parseFio2, MODES };
