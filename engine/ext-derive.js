/*
 * Антидефект — вычисляемые поля для правил вне пилота (rules/ext-rules.json).
 * engine/derive.js заморожен (тест stage7-gold), поэтому интервалы новых правил считаются здесь, до вызова движка
 * с базой вне пилота. Правила те же, что в derive.js: только полные отметки «дата, время, часовой пояс»;
 * неполная отметка или обратный порядок — значение не вычисляется (причина в reasons); введённое вручную значение
 * вычисляемого поля игнорируется.
 * Пересчёт единиц только точный и названный в словаре поля: мг ↔ мкг (×1000).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AntidefectExtDerive = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const FULL = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::\d\d)?(Z|[+-]\d\d:\d\d)$/;
  const ts = v => (typeof v === 'string' && FULL.test(v) ? Date.parse(v) : NaN);
  const INTERVALS = [
    ['cord_gas_minutes_after_birth', 'birth_at', 'cord_blood_gas_at', 60e3],
    ['hypothermia_start_hours_after_birth', 'birth_at', 'hypothermia_started_at', 3600e3],
    ['hypothermia_hours_before_rewarming', 'hypothermia_started_at', 'rewarming_started_at', 3600e3],
  ];
  const UNITS = [
    ['epinephrine_iv_mcg_kg_for_check', 'epinephrine_iv_dose_mcg_kg', 'epinephrine_iv_dose_mg_kg', 1000],
    ['epinephrine_et_mg_kg_for_check', 'epinephrine_et_dose_mg_kg', 'epinephrine_et_dose_mcg_kg', 1 / 1000],
  ];
  // первое измерение из списка ПОСЛЕ события: часы от события до него (список {at, …} с полными отметками)
  const FIRST_AFTER = [
    ['bili_hours_after_pt_start', 'phototherapy_started_at', 'bilirubin_measurements'],
    ['bili_hours_after_pt_stop', 'phototherapy_stopped_at', 'bilirubin_measurements'],
    ['bili_hours_after_exchange', 'exchange_transfusion_ended_at', 'bilirubin_measurements'],
    ['glucose_first_minutes_after_birth', 'birth_at', 'glucose_measurements', 60e3],
  ];
  INTERVALS.push(['exchange_duration_h', 'exchange_transfusion_started_at', 'exchange_transfusion_ended_at', 3600e3]);
  INTERVALS.push(['rbc_transfusion_duration_h', 'rbc_transfusion_started_at', 'rbc_transfusion_ended_at', 3600e3]);
  // наибольшее значение списка чисел (суточные дозы из записей)
  const LIST_MAX = [['amino_acids_max_g_kg_day', 'parenteral_amino_acids_g_kg_day'], ['ammonia_max_umol_l', 'ammonia_umol_l']];
  // наименьшее значение списка чисел (длительность сеансов)
  const LIST_MIN = [['kmc_session_min_minutes', 'kmc_sessions_minutes']];
  // наибольшая убыль массы от массы при рождении, %: [поле, масса при рождении, список масс]
  const LOSS = [['weight_loss_max_percent', 'birth_weight_g', 'body_weights_g']];
  const DERIVED_FIELDS = Object.freeze(INTERVALS.map(x => x[0]).concat(UNITS.map(x => x[0]), FIRST_AFTER.map(x => x[0]), LIST_MAX.map(x => x[0]), LIST_MIN.map(x => x[0]), LOSS.map(x => x[0]), ['rop_first_exam_age_days', 'rop_first_exam_pma_weeks']));
  // календарная дата (местная часть отметки «ГГГГ-ММ-ДД[Тчч:мм±чч:мм]») → номер суток; без даты — NaN
  const day = v => { const m = typeof v === 'string' && /^(\d{4})-(\d\d)-(\d\d)(?:T|$)/.exec(v); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; };
  const nums = l => (Array.isArray(l) && l.length && l.every(x => typeof x === 'number' && isFinite(x)) ? l : null);
  const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

  function derive(input) {
    const data = Object.assign({}, input || {}), reasons = {}, ignored = [];
    for (const f of DERIVED_FIELDS) if (f in data) { ignored.push(f); delete data[f]; }
    for (const [f, a, b, unit] of INTERVALS) {
      if (!(a in data) || !(b in data)) continue;
      const ta = ts(data[a]), tb = ts(data[b]);
      if (isNaN(ta) || isNaN(tb)) { reasons[f] = 'неполная отметка времени (нужны дата, время и часовой пояс) — интервал не вычисляется'; continue; }
      if (tb < ta) { reasons[f] = `противоречивая хронология: ${b} раньше ${a} — интервал не вычисляется`; continue; }
      data[f] = round((tb - ta) / unit, 2);
    }
    for (const [f, same, other, k] of UNITS) {
      const hs = typeof data[same] === 'number', ho = typeof data[other] === 'number';
      if (hs && ho && round(data[other] * k, 6) !== round(data[same], 6)) { reasons[f] = `доза записана в двух единицах с разными значениями (${same}, ${other}) — значение не вычисляется`; continue; }
      if (hs) data[f] = data[same]; else if (ho) data[f] = round(data[other] * k, 6);
    }
    for (const [f, ev, list, unit = 3600e3] of FIRST_AFTER) {
      if (!(ev in data) || !Array.isArray(data[list])) continue;
      const te = ts(data[ev]);
      if (isNaN(te)) { reasons[f] = 'неполная отметка времени события — интервал не вычисляется'; continue; }
      const bad = data[list].filter(x => !x || isNaN(ts(x.at)));
      const after = data[list].map(x => x && ts(x.at)).filter(t => !isNaN(t) && t > te).sort((a, b) => a - b);
      // неполная отметка у одного из измерений: первое «после» могло быть именно оно — интервал не вычисляется
      if (bad.length) { reasons[f] = 'у части измерений неполная отметка времени — интервал не вычисляется'; continue; }
      if (!after.length) { reasons[f] = `нет измерений после ${ev}`; continue; }
      data[f] = round((after[0] - te) / unit, 2);
    }
    for (const [f, list] of LIST_MAX) {
      if (!(list in data)) continue;
      const l = nums(data[list]);
      if (!l) { reasons[f] = `${list}: не все значения — числа, наибольшее не вычисляется`; continue; }
      data[f] = Math.max(...l);
    }
    for (const [f, list] of LIST_MIN) {
      if (!(list in data)) continue;
      const l = nums(data[list]);
      if (!l) { reasons[f] = `${list}: не все значения — числа, наименьшее не вычисляется`; continue; }
      data[f] = Math.min(...l);
    }
    for (const [f, bw, list] of LOSS) {
      if (!(bw in data) || !(list in data)) continue;
      const l = nums(data[list]);
      if (!l || !(typeof data[bw] === 'number' && data[bw] > 0)) { reasons[f] = 'масса при рождении или масса после рождения не числа — убыль не вычисляется'; continue; }
      data[f] = round(Math.max(0, ...l.map(w => (data[bw] - w) / data[bw] * 100)), 1);
    }
    // первый осмотр глазного дна: возраст в полных сутках по календарным датам и ПКВ (срок + возраст)
    if ('birth_at' in data && Array.isArray(data.rop_exam_dates) && data.rop_exam_dates.length) {
      const b = day(data.birth_at), ds = data.rop_exam_dates.map(day);
      if (isNaN(b) || ds.some(isNaN)) reasons.rop_first_exam_age_days = 'дата рождения или осмотра не распознана — возраст не вычисляется';
      else if (Math.min(...ds) < b) reasons.rop_first_exam_age_days = 'осмотр раньше даты рождения — возраст не вычисляется';
      else {
        data.rop_first_exam_age_days = Math.min(...ds) - b;
        if (typeof data.gestational_age_weeks === 'number') data.rop_first_exam_pma_weeks = round(data.gestational_age_weeks + data.rop_first_exam_age_days / 7, 2);
      }
    }
    return { data, reasons, ignored };
  }
  return Object.freeze({ VERSION: 'ext-0.1', DERIVED_FIELDS, derive });
}));
