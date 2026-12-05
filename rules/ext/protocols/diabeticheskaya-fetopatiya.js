// Диабетическая фетопатия — клинический протокол №27 от 15.09.2017 (редакция до 2018 г.). Цитаты дословно из текста
// протокола (база neo-pro). Пороги гипогликемии и тактика по уровню глюкозы правилами пока не проверяются (вопрос врачу:
// в протоколе разные пороги в разных разделах).
'use strict';
const { rule, req } = require('../common.js');
module.exports = {
  protocol: 'diabeticheskaya-fetopatiya', prefix: 'DFP',
  data_dictionary: {
    glucose_measurements: { description: 'Измерения глюкозы крови: время и значение', unit: 'ммоль/л', type: 'list', record_format: '{at, mmol}', since: 'ext-0.1' },
    glucose_first_minutes_after_birth: { description: 'Минут от рождения до первого измерения глюкозы (вычисляется)', unit: 'мин', type: 'derived', derived_from: ['birth_at', 'glucose_measurements'], since: 'ext-0.1' },
  },
  rules: [
    rule({ id: 'DFP-001', section: 'Диагностика → биохимический анализ крови',
      quotes: ['Определение уровень глюкозы в крови через 30-60 минут после рождения и в течение первых 3-х суток – через каждые 3-4 часа, далее до 6 дня 1 раз в день перед кормлением.', 'Измерьте уровень глюкозы в крови (УГК) через 30-60 минут после рождения.'],
      applies: 'отмечен протокол диабетической фетопатии; записано время рождения', when: { field: 'birth_at', op: 'present' },
      requires: 'первое измерение глюкозы через 30–60 минут после рождения',
      check: { all: [{ field: 'glucose_first_minutes_after_birth', op: 'gte', value: 30 }, { field: 'glucose_first_minutes_after_birth', op: 'lte', value: 60 }] },
      normativity: 'обязательно', marker: '«NB!», повелительная форма в алгоритме',
      data: [req('birth_at', 'Дата и время рождения', 'дата-время'), req('glucose_measurements', 'Измерения глюкозы со временем', 'ммоль/л')],
      caveats: ['Кратность измерений (каждые 3–4 часа первые 3 суток, далее 1 раз в день) правило не проверяет.'],
      ambiguities: [{ interim: '04.12.2026', text: 'Измерение раньше 30 минут правило считает отличием (буквальное «через 30–60 минут»). Нужна трактовка врача.' }] }),
  ],
};
