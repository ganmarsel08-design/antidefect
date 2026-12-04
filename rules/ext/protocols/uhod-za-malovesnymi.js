// Уход за маловесными новорождёнными — клинический протокол №177 от 13.01.2023. Цитаты дословно из текста протокола
// (база neo-pro). Протокол в основном сестринский; проверяемое по истории требование — длительность сеанса метода кенгуру.
'use strict';
const { rule, req } = require('../common.js');
module.exports = {
  protocol: 'uhod-za-malovesnymi', prefix: 'LBW',
  data_dictionary: {
    kmc_sessions_minutes: { description: 'Длительность сеансов метода кенгуру из записей', unit: 'мин', type: 'list', record_format: 'число', since: 'ext-0.1' },
    kmc_session_min_minutes: { description: 'Самый короткий записанный сеанс метода кенгуру (вычисляется)', unit: 'мин', type: 'derived', derived_from: ['kmc_sessions_minutes'], since: 'ext-0.1' },
  },
  rules: [
    rule({ id: 'LBW-001', section: 'Метод кенгуру',
      quotes: ['Если возможно, метод кенгуру должен продолжаться не менее одного часа.'],
      applies: 'записана длительность сеанса метода кенгуру', when: { field: 'kmc_sessions_minutes', op: 'present' },
      requires: 'каждый записанный сеанс метода кенгуру не менее 60 минут',
      check: { field: 'kmc_session_min_minutes', op: 'gte', value: 60 },
      normativity: 'рекомендуется', marker: '«должен … если возможно»',
      data: [req('kmc_sessions_minutes', 'Длительность сеансов кенгуру', 'мин')],
      caveats: ['Оговорка «если возможно»: при отличии проверьте, была ли причина прервать сеанс.'] }),
  ],
};
