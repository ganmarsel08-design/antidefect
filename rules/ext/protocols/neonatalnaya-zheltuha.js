// Неонатальная желтуха — клинический протокол №171 от 06.10.2022. Цитаты дословно из текста протокола (база neo-pro).
// Пороговые таблицы 1–3 (начало фототерапии / ОЗПК) правилами пока не проверяются: способ чтения таблицы между строками
// (возраст в часах через 6 ч) — вопрос врачу.
'use strict';
const { rule, req } = require('../common.js');
const SEC = 'Тактика лечения → Немедикаментозное лечение (фототерапия)';
const BILI = { description: 'Измерения общего билирубина сыворотки: время и значение', unit: 'мкмоль/л', type: 'list', record_format: '{at, umol}', since: 'ext-0.1' };
module.exports = {
  protocol: 'neonatalnaya-zheltuha', prefix: 'JAU',
  data_dictionary: {
    phototherapy_started_at: { description: 'Начало фототерапии', type: 'datetime', since: 'ext-0.1' },
    phototherapy_stopped_at: { description: 'Прекращение фототерапии', type: 'datetime', since: 'ext-0.1' },
    bilirubin_measurements: BILI,
    bili_hours_after_pt_start: { description: 'Часов от начала фототерапии до первого измерения билирубина после него (вычисляется)', unit: 'ч', type: 'derived', derived_from: ['phototherapy_started_at', 'bilirubin_measurements'], since: 'ext-0.1' },
    bili_hours_after_pt_stop: { description: 'Часов от прекращения фототерапии до первого измерения билирубина после него (вычисляется)', unit: 'ч', type: 'derived', derived_from: ['phototherapy_stopped_at', 'bilirubin_measurements'], since: 'ext-0.1' },
    ivig_dose_g_kg: { description: 'Иммуноглобулин человека в/в, доза', unit: 'г/кг', type: 'number', since: 'ext-0.1' },
  },
  rules: [
    rule({ id: 'JAU-001', section: SEC,
      quotes: ['повторно измерить уровень билирубина сыворотки крови через 4-6 часов после начала фототерапии и в последующем ‒ через каждые 12 часов;'],
      applies: 'начата фототерапия', when: { field: 'phototherapy_started_at', op: 'present' },
      requires: 'первое измерение билирубина после начала фототерапии — через 4–6 часов',
      check: { all: [{ field: 'bili_hours_after_pt_start', op: 'gte', value: 4 }, { field: 'bili_hours_after_pt_start', op: 'lte', value: 6 }] },
      normativity: 'рекомендуется', marker: 'без модального слова (перечень действий)',
      data: [req('phototherapy_started_at', 'Начало фототерапии', 'дата-время'), req('bilirubin_measurements', 'Измерения билирубина со временем', 'мкмоль/л')],
      caveats: ['Последующие измерения каждые 12 часов правило не проверяет.'],
      ambiguities: [{ interim: '04.12.2026', text: 'Измерение раньше 4 ч после начала: буквально — отличие; клинически может быть оправдано. Нужна трактовка врача.' }] }),
    rule({ id: 'JAU-002', section: SEC,
      quotes: ['через 12-18 часов после прекращения фототерапии следует провести контроль уровня билирубина.'],
      applies: 'фототерапия прекращена', when: { field: 'phototherapy_stopped_at', op: 'present' },
      requires: 'контроль билирубина через 12–18 часов после прекращения фототерапии',
      check: { all: [{ field: 'bili_hours_after_pt_stop', op: 'gte', value: 12 }, { field: 'bili_hours_after_pt_stop', op: 'lte', value: 18 }] },
      normativity: 'рекомендуется', marker: '«следует»',
      data: [req('phototherapy_stopped_at', 'Прекращение фототерапии', 'дата-время'), req('bilirubin_measurements', 'Измерения билирубина со временем', 'мкмоль/л')] }),
    rule({ id: 'JAU-003', section: 'Медикаментозное лечение',
      quotes: ['При неонатальной желтухе в качестве дополнения к фототерапии в случае продолжающегося повышения концентрации билирубина более, чем на 8,5 мкмоль/л, рекомендуется использовать внутривенный иммуноглобулин', 'доза – 0,5 – 1,0 г/кг (в среднем 0,8 г/кг);'],
      applies: 'вводился иммуноглобулин в/в (записана доза)', when: { field: 'ivig_dose_g_kg', op: 'present' },
      requires: 'доза иммуноглобулина 0,5–1,0 г/кг',
      check: { all: [{ field: 'ivig_dose_g_kg', op: 'gte', value: 0.5 }, { field: 'ivig_dose_g_kg', op: 'lte', value: 1.0 }] },
      normativity: 'рекомендуется', marker: '«рекомендуется»', evidence: 'УД–А',
      data: [req('ivig_dose_g_kg', 'Иммуноглобулин в/в', 'г/кг')],
      caveats: ['Показание (рост билирубина более чем на 8,5 мкмоль/л на фоне фототерапии) правило не проверяет.'] }),
  ],
};
