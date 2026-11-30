// Предложение схемы stage8-vent-observation-0.1 (ЧЕРНОВИК, docs/stage8/fio2-vent-schema-proposal.md). Не подключено к движку и словарю.
// Три уровня: validateStructure (= validateRaw) — только структура, НЕ доказывает соответствие значений источнику; validateEvidence — каждое значение связано со своей цитатой (offset внутри источника) и совпадает с ней;
// validateConfirmed — evidence + поэлементное подтверждение времени. Два слоя времени: validateRaw — сырое наблюдение как извлечено (время НЕ подтверждено); validateConfirmed — наблюдение, время которого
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
/** Структура сырого наблюдения (НЕ доказывает соответствие значений источнику — это validateEvidence). text обязателен: без текста цитату проверить нельзя — отказ. */
function validateStructure(o, text) {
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

/** Извлечение значения параметра из его цитаты. Возвращает число/строку или undefined. Правила узкие и явные. */
const RX = {
  pip_cmh2o: /\bPIP\s*(\d+(?:[.,]\d+)?)/i,
  peep_cmh2o: /\bPEEP\s*(\d+(?:[.,]\d+)?)/i,
  rate_per_min: /(?:(?<![А-Яа-яЁё])ЧДД?|(?<![А-Яа-яЁё])частота|\bRR)\s*(\d+(?:[.,]\d+)?)/i,
};
function valueFrom(param, frag, x) {
  if (param === 'fio2_fraction') {
    // только явно названная FiO2: «FiO2 0,4», «FiO2 30%». Безымянный процент («90%», SpO2 90%, влажность 60%) НЕ принимается.
    const m = /FiO2\s*(\d+(?:[.,]\d+)?\s*(?:%|доля)?)/i.exec(frag);
    if (m) return parseFio2(m[0]).fraction;
    // ячейка таблицы без подписи в самой цитате: нужна типизированная привязка заголовка столбца x.header = {start, fragment}, названного FiO2
    return x && x.header ? valueFromHeaderCell(frag, x.header) : undefined;
  }
  if (param === 'mode') { const t = /\b(CPAP|NIPPV|SIMV|HFOV)\b/i.exec(frag); return t ? t[1].toUpperCase() : undefined; }
  const m = RX[param] && RX[param].exec(frag); return m ? parseFloat(m[1].replace(',', '.')) : undefined;
}
const FIO2_HEADER = /^\s*(?:FiO2|FiO₂|фракция кислорода|концентрация кислорода)\s*,?\s*(?:\(?%\)?|доля)?\s*$/i;
function valueFromHeaderCell(cell, h) {
  if (!FIO2_HEADER.test(h.fragment)) return undefined;
  const c = /^\s*(\d+(?:[.,]\d+)?)\s*(%|доля)?\s*$/i.exec(cell); if (!c) return undefined;
  // единица — из ячейки или из заголовка («FiO2, %»)
  const unit = c[2] || (/%/.test(h.fragment) ? '%' : /доля/i.test(h.fragment) ? 'доля' : '');
  return unit ? parseFio2(c[1] + ' ' + unit).fraction : undefined;
}
const PARAMS = ['fio2_fraction', 'mode', 'pip_cmh2o', 'peep_cmh2o', 'rate_per_min'];
/** Доказательная проверка: для КАЖДОГО указанного параметра нужна своя цитата evidence[param] = {start, fragment}:
 *  offset точный (text.slice), цитата лежит внутри source, значение, разобранное из цитаты, РАВНО значению параметра.
 *  Составной источник допустим: у каждого значения своя цитата внутри него. mode: other — mode_raw должен входить в цитату. */
function validateEvidence(o, text) {
  const e = validateStructure(o, text);
  if (e.length) return e;
  const ev = o.evidence;
  if (!ev || typeof ev !== 'object') return ['evidence: у каждого значения нужна своя цитата'];
  const present = PARAMS.filter(k => o[k] !== undefined);
  for (const k of Object.keys(ev)) if (!present.includes(k)) e.push('evidence.' + k + ': цитата для параметра, которого нет');
  const s0 = o.source.start, s1 = s0 + o.source.fragment.length;
  for (const k of present) {
    const x = ev[k];
    if (!x || typeof x.fragment !== 'string' || !x.fragment) { e.push('evidence.' + k + ': нет цитаты'); continue; }
    if (!isInt(x.start) || text.slice(x.start, x.start + x.fragment.length) !== x.fragment) { e.push('evidence.' + k + ': offset не указывает на цитату'); continue; }
    if (x.start < s0 || x.start + x.fragment.length > s1) { e.push('evidence.' + k + ': цитата вне источника наблюдения'); continue; }
    if (k === 'mode' && o.mode === 'other') { if (!x.fragment.includes(o.mode_raw)) e.push('evidence.mode: mode_raw нет в цитате'); continue; }
    if (x.header !== undefined && (k !== 'fio2_fraction' || !isInt(x.header.start) || typeof x.header.fragment !== 'string' || text.slice(x.header.start, x.header.start + x.header.fragment.length) !== x.header.fragment)) { e.push('evidence.' + k + ': header — только для FiO2 и с точным offset заголовка столбца'); continue; }
    const v = valueFrom(k, x.fragment, x);
    if (v === undefined) e.push('evidence.' + k + ': в цитате нет значения этого параметра');
    else if (v !== o[k]) e.push('evidence.' + k + ': значение ' + o[k] + ' не совпадает с цитатой (' + v + ')');
  }
  return e;
}

/** Подтверждённое наблюдение: сырое + поэлементное подтверждение времени события (цитата события в тексте, относится к фрагменту источника, и основание). */
const DT = /(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})/g;
const wall = iso => iso.slice(0, 16);   // 'YYYY-MM-DDTHH:MM' — настенное время записи без смещения
const quoteWall = q => [...q.matchAll(DT)].map(m => `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}`);
/** Подтверждённое наблюдение = evidence + поэлементное подтверждение времени события.
 *  opts.tz — смещение организации (обязательно). Время наблюдения должно СОВПАДАТЬ с единственным временем в цитате события
 *  (дата, время, смещение, сутки); иное — только через явное экспертное исправление time_correction {original, reason, by} с provenance.
 *  record_time/unknown не становятся event_time молча: time_confirmation.from_basis обязан равняться заявленному time_basis. */
function validateConfirmed(o, text, opts) {
  const raw = Object.assign({}, o); const tc = raw.time_confirmation; delete raw.time_confirmation; delete raw.time_correction;
  const e = validateEvidence(raw, text);
  if (e.length === 1 && e[0].startsWith('text:')) return e;
  if (!opts || !/^[+-]\d{2}:\d{2}$/.test(opts.tz || '')) e.push('opts.tz: нужен часовой пояс организации');
  else if (validIso(o.observed_at) && !o.observed_at.endsWith(opts.tz)) e.push('observed_at: смещение ' + o.observed_at.slice(-6) + ' не равно поясу организации ' + opts.tz);
  if (!tc || typeof tc !== 'object') { e.push('time_confirmation: время события не подтверждено поэлементно'); return e; }
  if (tc.time_is_event !== true) e.push('time_confirmation.time_is_event: нужно явное true');
  if (tc.from_basis !== o.time_basis) e.push('time_confirmation.from_basis: должно совпадать с заявленным time_basis (' + o.time_basis + ') — переход в event_time явный');
  if (typeof tc.basis_reason !== 'string' || !tc.basis_reason.trim()) e.push('time_confirmation.basis_reason: нужно основание');
  if (typeof tc.event_quote !== 'string' || !tc.event_quote.trim()) { e.push('time_confirmation.event_quote: нужна цитата события'); return e; }
  if (!text.includes(tc.event_quote)) { e.push('time_confirmation.event_quote: цитаты нет в тексте'); return e; }
  if (isInt(o.source && o.source.start)) {
    const a = text.lastIndexOf('\n', o.source.start) + 1, b0 = text.indexOf('\n', o.source.start), line = text.slice(a, b0 < 0 ? text.length : b0);
    if (!line.includes(tc.event_quote)) e.push('time_confirmation.event_quote: цитата не относится к строке фрагмента источника');
  }
  if (validIso(o.observed_at) && /T\d{2}:\d{2}:(\d{2})/.test(o.observed_at) && !/T\d{2}:\d{2}:00/.test(o.observed_at)) e.push('observed_at: секунды не подтверждены — цитата минутной точности; ненулевые секунды отклоняются');
  const qt = quoteWall(tc.event_quote);
  if (qt.length !== 1) e.push('time_confirmation.event_quote: в цитате должно быть ровно одно время события (найдено ' + qt.length + ')');
  else if (validIso(o.observed_at) && wall(o.observed_at) !== qt[0]) {
    const c = o.time_correction;
    if (!c || typeof c !== 'object' || c.original !== qt[0] || typeof c.reason !== 'string' || !c.reason.trim() || typeof c.by !== 'string' || !c.by.trim())
      e.push('observed_at: ' + wall(o.observed_at) + ' не совпадает со временем в цитате ' + qt[0] + ' — нужно явное экспертное исправление time_correction {original, reason, by}');
  } else if (o.time_correction !== undefined) e.push('time_correction: исправление не нужно — время совпадает с цитатой');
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
module.exports = { validateStructure, validateRaw: validateStructure, validateEvidence, validateConfirmed, validIso, parseFio2, normalizeMode, MODES };
