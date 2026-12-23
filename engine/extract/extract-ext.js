/*
 * Антидефект — извлечение сведений для протоколов вне пилота (база rules/ext-rules.json).
 *
 * Те же принципы, что у engine/extract/extract.js: значение только из текста с точной цитатой, «нет» только при явном
 * отрицании, дата-время только когда в записи есть и дата, и время, единицы не пересчитываются. Правила этого модуля
 * передаются в extract() через opts.ext и применяются только для протоколов, отмеченных врачом, — без них результат
 * извлечения прежний (эталоны этапов 7–8 не меняются).
 * Модуль не подключает движок правил и базу правил.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./extract.js'));
  else root.AntidefectExtractExt = factory(root.AntidefectExtract);
}(typeof self !== 'undefined' ? self : this, function (X) {
  'use strict';
  const { DT, iso, num } = X.helpers;
  const W = '[\\wА-Яа-яЁё]*';
  const T = (f, v) => () => [{ f, v }];
  const RES = 'Реанимация и асфиксия';

  // дата и время рождения: «Родился 03.07.2026 в 04:50», «Родилась 03.07.2026 04:50» — время события (рождение) прямо в записи
  const BIRTH = { re: /[Рр]одил(?:ся|ась)\s+(\d\d)\.(\d\d)\.(\d{4})\s+(?:в\s+)?(\d\d):(\d\d)/g, g: 'o',
    emit: (m, c) => [{ f: 'birth_at', v: iso(m, 1, c.tz), tb: 'event_time', ts: 'дата и время рождения в записи' }] };

  // желтуха и ГБН: общие сведения (фототерапия, билирубин, иммуноглобулин)
  const PT_START = { re: new RegExp(DT + ' — (?:начат' + W + '|начало) фототерапи', 'g'), inline: true, emit: (m, c) => [{ f: 'phototherapy_started_at', v: iso(m, 1, c.tz) }] };
  const PT_STOP = { re: new RegExp(DT + ' — (?:фототерапи' + W + ' (?:прекращен|отменен|завершен|остановлен)' + W + '|(?:прекращен|отменен|завершен)' + W + ' фототерапи|отмена фототерапии)', 'g'), inline: true, emit: (m, c) => [{ f: 'phototherapy_stopped_at', v: iso(m, 1, c.tz) }] };
  const BILI = { re: new RegExp(DT + ' — (?:[Оо]бщий билирубин(?: сыворотки)?|ОБС|ОБ|[Бб]илирубин общий)[^\\d\\n]{0,12}?(\\d{2,3}(?:[,.]\\d)?) ?мкмоль\\/л', 'g'), list: 'bilirubin_measurements',
    emit: (m, c) => [{ f: 'bilirubin_measurements', v: { at: iso(m, 1, c.tz), umol: num(m[6]) } }] };
  const IVIG = { re: new RegExp('(?<!анти[- ]?(?:резус|D)[- ]?)(?:[Ии]ммуноглобулин' + W + '(?: человека)?(?: для внутривенного введения| в\\/в)?|ВВИГ)[^.;\\n]{0,50}?(\\d(?:[,.]\\d+)?) ?г\\/кг', 'g'), g: 'unp',
    emit: m => { const s = m.index + m[0].lastIndexOf(m[1]); return [{ f: 'ivig_dose_g_kg', v: num(m[1]), s, e: s + m[1].length + 5 }]; } };
  const JAU = [PT_START, PT_STOP, BILI, IVIG];

  // питание: объём при начале обогащения, суточные дозы аминокислот, масса тела после рождения (без даты — время не нужно)
  const NUT = 'Питание';
  const FORT = { re: /(?:[Оо]богащени[ея] (?:грудного )?молока|[Фф]ортификатор[\wА-Яа-яЁё]*)[^.;\n]{0,40}?(?:начат[\wА-Яа-яЁё]*|начинаем|добавлен[\wА-Яа-яЁё]*)[^.;\n]{0,30}?при объ[её]ме(?: энтерального)?(?: питания)? (\d{2,3}) ?мл\/кг/g, g: 'unp',
    emit: m => { const s = m.index + m[0].lastIndexOf(m[1]); return [{ f: 'fortifier_start_volume_ml_kg', v: +m[1], s, e: s + m[1].length + 6 }]; } };
  const AA = { re: /[Аа]минокислот[\wА-Яа-яЁё]*(?: \(парентерально\)| парентерально)?[^.;\n\d]{0,30}?(\d(?:[,.]\d+)?) ?г\/кг(?:\/сут(?:ки)?|\/день| в сутки)/g, list: 'parenteral_amino_acids_g_kg_day',
    emit: m => { const s = m.index + m[0].lastIndexOf(m[1]); return [{ f: 'parenteral_amino_acids_g_kg_day', v: num(m[1]), s, e: s + m[1].length + 9 }]; } };
  const WT = { re: /(?:[Мм]асса(?: тела)?|[Вв]ес)(?: сегодня)?:? (\d{3,4}) ?г(?![\wА-Яа-яЁё])/g, list: 'body_weights_g',
    emit: m => { const s = m.index + m[0].lastIndexOf(m[1]); return [{ f: 'body_weights_g', v: +m[1], s, e: s + m[1].length + 2 }]; } };

  // препараты крови и полицитемия
  const BLOOD = 'Препараты крови';
  const RBC = '(?:гемо)?(?:трансфузи' + W + '|переливани' + W + ') (?:отмыт' + W + ' |фильтрованн' + W + ' )?(?:эритроцит' + W + '|ЭМОЛТ|ЭВ)';
  const TRF = [
    { re: new RegExp(DT + ' — (?:начат' + W + ' |начало )' + RBC, 'g'), inline: true, emit: (m, c) => [{ f: 'rbc_transfusion_started_at', v: iso(m, 1, c.tz) }] },
    { re: new RegExp(DT + ' — (?:' + RBC + '[^.;\\n]{0,40}? (?:окончен|завершен|закончен)' + W + '|(?:окончание|завершение) ' + RBC + ')', 'g'), inline: true, emit: (m, c) => [{ f: 'rbc_transfusion_ended_at', v: iso(m, 1, c.tz) }] },
    { re: /(?:СЗП|[Сс]вежезамороженн[\wА-Яа-яЁё]* плазм[\wА-Яа-яЁё]*)[^.;\n\d]{0,40}?(\d{1,2}) ?мл\/кг(?![\/\wА-Яа-яЁё])/g, g: 'unp',
      emit: m => { const s = m.index + m[0].lastIndexOf(m[1]); return [{ f: 'ffp_dose_ml_kg', v: +m[1], s, e: s + m[1].length + 6 }]; } },
  ];
  const HCT = (kind, f) => ({ re: new RegExp('[' + kind[0].toUpperCase() + kind[0] + ']' + kind.slice(1) + W + ' (?:гематокрит|Ht|Hct)[^.;\\n\\d]{0,12}?(\\d{2}(?:[,.]\\d)?) ?%', 'g'), g: 'unp',
    emit: m => { const s = m.index + m[0].lastIndexOf(m[1]); return [{ f, v: num(m[1]), s, e: s + m[1].length + 1 }]; } });
  const POL = [HCT('капиллярн', 'hct_capillary_percent'), HCT('венозн', 'hct_venous_percent')];

  // БЛД: кофеин (доза насыщения, поддерживающая); ретинопатия: даты осмотров глазного дна
  const CAF = '[Кк]офеин' + W + '(?: цитрат' + W + ')?';
  const cafRule = (re, f) => ({ re, g: 'unp', emit: m => { const s = m.index + m[0].lastIndexOf(m[1]); return [{ f, v: num(m[1]), s, e: s + m[1].length + 6 }]; } });
  const BPD = [
    cafRule(new RegExp(CAF + '[^.;\\n]{0,40}?(\\d{1,2}(?:[,.]\\d)?) ?мг\\/кг[^.;\\n]{0,30}?(?:доз[аы] насыщения|насыщающ|нагрузочн)', 'g'), 'caffeine_loading_dose_mg_kg'),
    cafRule(new RegExp('(?:[Дд]оз[аы] насыщения|[Нн]асыщающ' + W + ' доз' + W + '|[Нн]агрузочн' + W + ' доз' + W + ')[^.;\\n]{0,10}?' + CAF + '[^.;\\n\\d]{0,20}?(\\d{1,2}(?:[,.]\\d)?) ?мг\\/кг', 'g'), 'caffeine_loading_dose_mg_kg'),
    cafRule(new RegExp(CAF + '[^.;\\n]{0,40}?(\\d{1,2}(?:[,.]\\d)?) ?мг\\/кг[^.;\\n]{0,30}?поддерживающ', 'g'), 'caffeine_maintenance_dose_mg_kg'),
    cafRule(new RegExp('[Пп]оддерживающ' + W + ' доз' + W + '[^.;\\n]{0,10}?' + CAF + '[^.;\\n\\d]{0,20}?(\\d{1,2}(?:[,.]\\d)?) ?мг\\/кг', 'g'), 'caffeine_maintenance_dose_mg_kg'),
  ];
  const EYE = '(?:осмотр (?:офтальмолог' + W + '|окулист' + W + '|глазного дна)|[Оо]фтальмолог' + W + '|[Оо]кулист' + W + ')';
  const ymd = (m, i) => `${m[i + 2]}-${m[i + 1]}-${m[i]}`;
  const ROP = [BIRTH,
    { re: new RegExp('(\\d\\d)\\.(\\d\\d)\\.(\\d{4})(?: \\d\\d:\\d\\d)? — ' + EYE, 'g'), list: 'rop_exam_dates', emit: m => [{ f: 'rop_exam_dates', v: ymd(m, 1), s: m.index, e: m.index + 10 }] },
    { re: new RegExp('[Оо]смотр (?:офтальмолог' + W + '|окулист' + W + '|глазного дна) (?:от )?(\\d\\d)\\.(\\d\\d)\\.(\\d{4})', 'g'), list: 'rop_exam_dates', emit: m => { const s = m.index + m[0].length - 10; return [{ f: 'rop_exam_dates', v: ymd(m, 1), s, e: s + 10 }]; } },
  ];

  // ЦМВ: разовые дозы ганцикловира и валганцикловира; диабетическая фетопатия: измерения глюкозы со временем
  const doseRule = (drug, f) => ({ re: new RegExp('(?<![Вв]ал)' + drug + W + '[^.;\\n\\d]{0,40}?(\\d{1,2}(?:[,.]\\d)?) ?мг\\/кг(?![\\/\\wА-Яа-яЁё])', 'g'), g: 'unp',
    emit: m => { const s = m.index + m[0].lastIndexOf(m[1]); return [{ f, v: num(m[1]), s, e: s + m[1].length + 6 }]; } });
  const CMV = [doseRule('[Гг]анцикловир', 'ganciclovir_dose_mg_kg'), doseRule('[Вв]алганцикловир', 'valganciclovir_dose_mg_kg')];
  const GLU = { re: new RegExp(DT + ' — (?:[Гг]люкоза(?: (?:капиллярной |венозной )?крови)?|УГК|[Уу]ровень глюкозы(?: в крови)?|[Сс]ахар крови)[^\\d\\n]{0,12}?(\\d{1,2}(?:[,.]\\d{1,2})?) ?ммоль\\/л', 'g'), list: 'glucose_measurements',
    emit: (m, c) => [{ f: 'glucose_measurements', v: { at: iso(m, 1, c.tz), mmol: num(m[6]) } }] };

  // гипераммониемия: аммиак, дезинтоксикация; пороки диафрагмы: маска/CPAP в родильном зале; уход: сеансы кенгуру
  const NH3 = { re: /(?:[Аа]ммиак(?: крови| в крови)?|NH3)[^.;\n\d]{0,12}?(\d{2,4}(?:[,.]\d)?) ?мкмоль\/л/g, list: 'ammonia_umol_l',
    emit: m => { const s = m.index + m[0].lastIndexOf(m[1]); return [{ f: 'ammonia_umol_l', v: num(m[1]), s, e: s + m[1].length + 9 }]; } };
  const DETOX = { re: /(?<![Нн]е (?:проводил[\wА-Яа-яЁё]* |назначал[\wА-Яа-яЁё]* )?)(?:[Фф]енилбутират|[Бб]ензоат натрия|[Фф]енилацетат|[Гг]емодиализ|[Гг]емодиафильтраци|[Пп]еритонеальн[\wА-Яа-яЁё]* диализ)/g, g: 'unp', emit: T('ammonia_detox_given', true) };
  const inDR = line => /[Рр]одильн[\wА-Яа-яЁё]* зал|[Рр]одзал|[Пп]ри рождении|[Пп]осле рождения/.test(line);
  const DRMASK = [
    { re: /(?:ИВЛ|[Вв]ентиляци[\wА-Яа-яЁё]*) (?:мешком (?:Амбу )?(?:и|через) )?(?:лицевой )?маской|[Мм]асочн[\wА-Яа-яЁё]* (?:ИВЛ|вентиляци[\wА-Яа-яЁё]*)|(?<![\wА-Яа-яЁё])n?(?:CPAP|СРАР)(?![\wА-Яа-яЁё])/g, g: 'unp', when: inDR, emit: T('dr_mask_or_cpap', true) },
    { re: /(?:ИВЛ|[Вв]ентиляци[\wА-Яа-яЁё]*) (?:лицевой )?маской и CPAP не проводил[\wА-Яа-яЁё]*|[Бб]ез (?:масочной (?:ИВЛ|вентиляции)|ИВЛ (?:лицевой )?маской)(?: и CPAP)?/g, when: inDR, emit: T('dr_mask_or_cpap', false) },
  ];
  const KMC = { re: /(?:[Мм]етод[\wА-Яа-яЁё]* кенгуру|[Кк]енгуру-уход|[Кк]онтакт кожа к коже)[^.;\n\d]{0,30}?(\d{1,3}(?:[,.]\d)?) ?(час[\wА-Яа-яЁё]*|ч\b|мин[\wА-Яа-яЁё]*)/g, list: 'kmc_sessions_minutes',
    emit: m => { const s = m.index + m[0].lastIndexOf(m[1]); const v = /^ч/.test(m[2]) ? Math.round(num(m[1]) * 60) : num(m[1]); return [{ f: 'kmc_sessions_minutes', v, s, e: s + m[1].length + 1 + m[2].length }]; } };

  const BY_PROTOCOL = {
    'neonatalnaya-zheltuha': JAU,
    'enteralnoe-pitanie': [FORT],
    'ispolzovanie-preparatov-donorskoy-krovi': TRF,
    policitemiya: POL,
    bld: BPD,
    retinopatiya: ROP,
    cmv: CMV,
    giperammoniemiya: [NH3, DETOX],
    'poroki-razvitiya-diafragmy': DRMASK,
    'uhod-za-malovesnymi': [KMC],
    'diabeticheskaya-fetopatiya': [BIRTH, GLU],
    'parenteralnoe-pitanie': [AA, WT],
    gbn: JAU.concat([
      { re: new RegExp(DT + ' — (?:начат' + W + ' |начало )ОЗПК|' + DT + ' — (?:начат' + W + ' |начало )(?:операци' + W + ' )?заменного переливания', 'g'), inline: true,
        emit: (m, c) => [{ f: 'exchange_transfusion_started_at', v: m[1] ? iso(m, 1, c.tz) : iso(m, 6, c.tz) }] },
      { re: new RegExp(DT + ' — (?:ОЗПК|заменное переливание(?: крови)?) (?:окончен|завершен|закончен)' + W + '|' + DT + ' — (?:окончание|завершение) ОЗПК', 'g'), inline: true,
        emit: (m, c) => [{ f: 'exchange_transfusion_ended_at', v: m[1] ? iso(m, 1, c.tz) : iso(m, 6, c.tz) }] },
      { re: /ОЗПК[^.;\n]{0,60}?(\d{2,3}) ?мл\/кг(?![\/\wА-Яа-яЁё])/g, g: 'unp', emit: m => { const s = m.index + m[0].lastIndexOf(m[1]); return [{ f: 'exchange_volume_ml_kg', v: +m[1], s, e: s + m[1].length + 6 }]; } },
      { re: /[Оо]тёчн[\wА-Яа-яЁё]* форм[\wА-Яа-яЁё]* ГБН|[Оо]течн[\wА-Яа-яЁё]* форм[\wА-Яа-яЁё]* ГБН|ГБН,? отёчная форма|ГБН,? отечная форма/g, g: 'unp', emit: T('gbn_hydrops', true) },
    ]),
    'asfiksiya-pri-rozhdenii': [
      BIRTH,
      { re: new RegExp('(?:[Дд]иагноз' + W + ':?|[Вв]ыставлен' + W + ' диагноз:?|[Уу]становлен' + W + ' диагноз:?)[^.;\\n]{0,60}?асфикси', 'g'), g: 'unp', emit: T('asphyxia_diagnosed', true) },
      { re: new RegExp(DT + ' — (?:КОС|[Гг]азы крови|[Кк]ровь на (?:КОС|газы))[^.;\\n]{0,15}?(?:из )?(?:пережатой )?(?:артерии пуповины|пуповинн' + W + ' (?:артериальн' + W + ' )?кров' + W + ')', 'g'), inline: true,
        emit: (m, c) => [{ f: 'cord_blood_gas_at', v: iso(m, 1, c.tz) }] },
      { re: new RegExp('(?:[Нн]ачат' + W + '|[Пп]роводит' + W + '|[Пп]роведен' + W + ') (?:лечебн' + W + '|терапевтическ' + W + ') (?:общ' + W + ' )?гипотерми', 'g'), g: 'unpo', emit: T('therapeutic_hypothermia', true) },
      { re: new RegExp('(?:[Лл]ечебн' + W + '|[Тт]ерапевтическ' + W + ') гипотерми' + W + ' не (?:проводил|показан|начат)', 'g'), g: 'u', emit: T('therapeutic_hypothermia', false) },
      { re: new RegExp(DT + ' — (?:начат' + W + '|начало) (?:лечебн' + W + '|терапевтическ' + W + ') (?:общ' + W + ' )?гипотерми', 'g'), inline: true, emit: (m, c) => [{ f: 'hypothermia_started_at', v: iso(m, 1, c.tz) }] },
      { re: new RegExp(DT + ' — (?:начат' + W + ' |начало )?согревани', 'g'), inline: true, emit: (m, c) => [{ f: 'rewarming_started_at', v: iso(m, 1, c.tz) }] },
      { re: new RegExp('[Кк]ритери' + W + '[^.;\\n]{0,40}?групп' + W + ' [«"]?[АA](?![\\wА-Яа-яЁё])', 'g'), g: 'unp', emit: T('hypothermia_criteria_documented', true) },
    ],
    'reanimaciya-novorozhdennyh': [
      { re: /[Пп]ервичн[\wА-Яа-яЁё]* реанимаци[\wА-Яа-яЁё]* не (?:потребовал|проводил)[\wА-Яа-яЁё]*|[Рр]еанимационн[\wА-Яа-яЁё]* мероприяти[\wА-Яа-яЁё]* не (?:потребовал|проводил)[\wА-Яа-яЁё]*/g, g: 'u', emit: T('resuscitation_needed', false) },
      { re: /[Пп]роведен[\wА-Яа-яЁё]* (?:первичн[\wА-Яа-яЁё]* )?реанимаци|[Пп]ервичн[\wА-Яа-яЁё]* реанимаци[\wА-Яа-яЁё]* в родильном зале:/g, g: 'unpo', emit: T('resuscitation_needed', true) },
      // эпинефрин: доза и путь в одной записи; единица записи сохраняется (мкг/кг и мг/кг — разные поля)
      { re: /(?:[Ээ]пинефрин|[Аа]дреналин)[^.;\n]{0,40}?(\d+(?:[,.]\d+)?) ?(мкг|мг)\/кг[^.;\n]{0,25}?(в\/в|внутривенно|в пупочную вену|эндотрахеально|интратрахеально|в ЭТТ)/g, g: 'unp',
        emit: m => { const et = /трахеальн|ЭТТ/.test(m[3]); const s = m.index + m[0].indexOf(m[1]);
          return [{ f: 'epinephrine_' + (et ? 'et' : 'iv') + '_dose_' + (m[2] === 'мкг' ? 'mcg' : 'mg') + '_kg', v: num(m[1]), s, e: s + m[1].length + m[2].length + 4 }]; } },
      { re: /(?:[Нн]ачальн[\wА-Яа-яЁё]*|[Сс]тартов[\wА-Яа-яЁё]*) (?:концентраци[\wА-Яа-яЁё]* )?(?:O2|О2|кислорода|FiO2)[^.;\n]{0,20}?(\d{2,3}) ?%/g, g: 'unp', emit: m => [{ f: 'initial_ventilation_o2_percent', v: +m[1] }] },
      { re: /[Вв]ентиляци[\wА-Яа-яЁё]* (?:мешком|маской|мешком и маской|Т-системой)[^.;\n]{0,30}?(?:воздухом|воздух) \(?21 ?%/g, g: 'unp', emit: m => { const s = m.index + m[0].indexOf('21'); return [{ f: 'initial_ventilation_o2_percent', v: 21, s, e: s + 3 }]; } },
      { re: /(\d+(?:[,.]\d+)?) ?мл\/кг(?![\/\wА-Яа-яЁё])[^.;\n]{0,50}?(?:болюсно|струйно|для восполнения ОЦК|восполнени[\wА-Яа-яЁё]* ОЦК)/g, g: 'unp', emit: m => [{ f: 'volume_bolus_ml_kg', v: num(m[1]) }] },
      { re: /(?:[Вв]осполнени[\wА-Яа-яЁё]* ОЦК|[Бб]олюс[\wА-Яа-яЁё]*)[^.;\n]{0,50}?(\d+(?:[,.]\d+)?) ?мл\/кг(?![\/\wА-Яа-яЁё])/g, g: 'unp', emit: m => { const s = m.index + m[0].lastIndexOf(m[1]); return [{ f: 'volume_bolus_ml_kg', v: num(m[1]), s, e: s + m[1].length + 6 }]; } },
    ],
  };
  const CRITICAL = /^(phototherapy_started_at|phototherapy_stopped_at|bilirubin_measurements|ivig_dose_g_kg|exchange_.*|gbn_hydrops|birth_at|cord_blood_gas_at|hypothermia_started_at|rewarming_started_at|therapeutic_hypothermia|asphyxia_diagnosed|epinephrine_.*|initial_ventilation_o2_percent|volume_bolus_ml_kg|resuscitation_needed|fortifier_start_volume_ml_kg|rbc_transfusion_started_at|rbc_transfusion_ended_at|ffp_dose_ml_kg|hct_capillary_percent|hct_venous_percent|caffeine_loading_dose_mg_kg|caffeine_maintenance_dose_mg_kg|rop_exam_dates|ganciclovir_dose_mg_kg|valganciclovir_dose_mg_kg|glucose_measurements|ammonia_umol_l|ammonia_detox_given|dr_mask_or_cpap|kmc_sessions_minutes|parenteral_amino_acids_g_kg_day|body_weights_g)$/;
  const GROUPS = { birth_at: 'Ребёнок и организация' };
  for (const f of ['caffeine_loading_dose_mg_kg', 'caffeine_maintenance_dose_mg_kg']) GROUPS[f] = 'Дыхание';
  GROUPS.rop_exam_dates = 'Осмотры специалистов';
  GROUPS.ganciclovir_dose_mg_kg = GROUPS.valganciclovir_dose_mg_kg = 'Инфекции';
  GROUPS.glucose_measurements = 'Глюкоза';
  GROUPS.ammonia_umol_l = GROUPS.ammonia_detox_given = 'Обмен веществ';
  GROUPS.dr_mask_or_cpap = 'Реанимация и асфиксия';
  GROUPS.kmc_sessions_minutes = 'Уход';
  for (const f of ['rbc_transfusion_started_at', 'rbc_transfusion_ended_at', 'ffp_dose_ml_kg', 'hct_capillary_percent', 'hct_venous_percent']) GROUPS[f] = BLOOD;
  for (const f of ['fortifier_start_volume_ml_kg', 'parenteral_amino_acids_g_kg_day', 'body_weights_g']) GROUPS[f] = NUT;
  for (const f of ['phototherapy_started_at', 'phototherapy_stopped_at', 'bilirubin_measurements', 'ivig_dose_g_kg', 'exchange_transfusion_started_at', 'exchange_transfusion_ended_at', 'exchange_volume_ml_kg', 'gbn_hydrops']) GROUPS[f] = 'Желтуха и ГБН';
  for (const f of ['asphyxia_diagnosed', 'cord_blood_gas_at', 'therapeutic_hypothermia', 'hypothermia_started_at', 'rewarming_started_at', 'hypothermia_criteria_documented',
    'resuscitation_needed', 'epinephrine_iv_dose_mcg_kg', 'epinephrine_iv_dose_mg_kg', 'epinephrine_et_dose_mcg_kg', 'epinephrine_et_dose_mg_kg', 'initial_ventilation_o2_percent', 'volume_bolus_ml_kg']) GROUPS[f] = RES;

  /** Правила извлечения для отмеченных протоколов (id из реестра). Пусто → null (извлечение как раньше). */
  // списки со временем у элемента: время записи «ДД.ММ.ГГГГ ЧЧ:ММ — …» подтверждает врач по каждому элементу
  const TIME_LISTS = { bilirubin_measurements: 'at', glucose_measurements: 'at' };
  function forProtocols(ids) {
    const seen = new Set(), rules = [];
    for (const id of ids || []) for (const r of BY_PROTOCOL[id] || []) if (!seen.has(r)) { seen.add(r); rules.push(r); }
    return rules.length ? { rules, critical: CRITICAL, groups: GROUPS, timeLists: TIME_LISTS } : null;
  }
  return { forProtocols, protocols: Object.keys(BY_PROTOCOL) };
}));
