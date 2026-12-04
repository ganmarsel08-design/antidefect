// Использование препаратов донорской крови у новорождённых — клинический протокол (реквизиты — каталог протоколов).
// Цитаты дословно из текста протокола (база neo-pro). Пороги показаний к трансфузии (таблицы Hb/тромбоцитов) в тексте
// базы переданы с нарушенной вёрсткой — правилами не проверяются до сверки с исходным PDF.
'use strict';
const { rule, req } = require('../common.js');
module.exports = {
  protocol: 'ispolzovanie-preparatov-donorskoy-krovi', prefix: 'TRF',
  data_dictionary: {
    rbc_transfusion_started_at: { description: 'Начало трансфузии эритроцитсодержащего компонента', type: 'datetime', since: 'ext-0.1' },
    rbc_transfusion_ended_at: { description: 'Окончание трансфузии эритроцитсодержащего компонента', type: 'datetime', since: 'ext-0.1' },
    rbc_transfusion_duration_h: { description: 'Длительность трансфузии эритроцитсодержащего компонента, ч (вычисляется)', unit: 'ч', type: 'derived', derived_from: ['rbc_transfusion_started_at', 'rbc_transfusion_ended_at'], since: 'ext-0.1' },
    ffp_dose_ml_kg: { description: 'Свежезамороженная плазма, доза', unit: 'мл/кг', type: 'number', since: 'ext-0.1' },
  },
  rules: [
    rule({ id: 'TRF-001', section: 'Особенности трансфузии у новорождённых',
      quotes: ['продолжительность трансфузии при этом составляет 4 часа (но не более)'],
      applies: 'проведена трансфузия эритроцитсодержащего компонента (записаны начало и окончание)', when: { all: [{ field: 'rbc_transfusion_started_at', op: 'present' }, { field: 'rbc_transfusion_ended_at', op: 'present' }] },
      requires: 'продолжительность трансфузии не более 4 часов',
      check: { field: 'rbc_transfusion_duration_h', op: 'lte', value: 4 },
      normativity: 'обязательно', marker: '«но не более»', evidence: 'УУР C',
      data: [req('rbc_transfusion_started_at', 'Начало трансфузии', 'дата-время'), req('rbc_transfusion_ended_at', 'Окончание трансфузии', 'дата-время')],
      caveats: ['Скорость введения (до 6 мл/кг/ч при 20 мл/кг, до 5 мл/кг/ч при 15 мл/кг) правило не проверяет.', 'При нескольких трансфузиях врач выбирает одну на шаге 2 — правило проверяет её.'],
      ambiguities: [{ interim: '04.12.2026', text: 'Фраза стоит после примера с объёмами 15–20 мл/кг; правило относит её к эритроцитсодержащим компонентам. Относится ли она ко всем компонентам — нужна трактовка врача.' }] }),
    rule({ id: 'TRF-002', section: 'Свежезамороженная плазма → доза',
      quotes: ['СЗП вводится в дозе 10–15 мл/кг в течение 30 минут; при состояниях с выраженным дефицитом фактора объем переливаемой СЗП составляет 20 мл/кг.'],
      applies: 'переливалась СЗП (записана доза)', when: { field: 'ffp_dose_ml_kg', op: 'present' },
      requires: 'доза СЗП 10–15 мл/кг (20 мл/кг — при выраженном дефиците фактора)',
      check: { all: [{ field: 'ffp_dose_ml_kg', op: 'gte', value: 10 }, { field: 'ffp_dose_ml_kg', op: 'lte', value: 15 }] },
      normativity: 'рекомендуется', marker: 'без модального слова («вводится»)',
      data: [req('ffp_dose_ml_kg', 'Доза СЗП', 'мл/кг')],
      caveats: ['Доза 20 мл/кг при выраженном дефиците фактора допустима по протоколу; правило дефицит не распознаёт — при отличии проверьте показание вручную.', 'Длительность введения (30 минут) правило не проверяет.'] }),
  ],
};
