// Бронхолёгочная дисплазия — клинический протокол №210 от 28.06.2024. Цитаты дословно из текста протокола (база neo-pro).
// Схема дексаметазона (дни курса) и диуретики правилами пока не проверяются: нужна запись доз по дням курса.
'use strict';
const { rule, req } = require('../common.js');
const Q = 'Кофеин цитрат (3мл) в/в 20 мг/кг – в первые сутки жизни (доза насыщения), 5-10мг/кг – поддерживающая доза';
module.exports = {
  protocol: 'bld', prefix: 'BPD',
  data_dictionary: {
    caffeine_loading_dose_mg_kg: { description: 'Кофеина цитрат, доза насыщения', unit: 'мг/кг', type: 'number', since: 'ext-0.1' },
    caffeine_maintenance_dose_mg_kg: { description: 'Кофеина цитрат, поддерживающая доза', unit: 'мг/кг', type: 'number', since: 'ext-0.1' },
  },
  rules: [
    rule({ id: 'BPD-001', section: 'Медикаментозное лечение → кофеин',
      quotes: [Q],
      applies: 'введена доза насыщения кофеина цитрата', when: { field: 'caffeine_loading_dose_mg_kg', op: 'present' },
      requires: 'доза насыщения кофеина цитрата 20 мг/кг',
      check: { field: 'caffeine_loading_dose_mg_kg', op: 'eq', value: 20 },
      normativity: 'рекомендуется', marker: 'схема дозирования без модального слова',
      data: [req('caffeine_loading_dose_mg_kg', 'Кофеин, доза насыщения', 'мг/кг')],
      caveats: ['Введение «в первые сутки жизни» правило не проверяет (счёт суток — см. решение 01.12).'] }),
    rule({ id: 'BPD-002', section: 'Медикаментозное лечение → кофеин',
      quotes: [Q],
      applies: 'назначена поддерживающая доза кофеина цитрата', when: { field: 'caffeine_maintenance_dose_mg_kg', op: 'present' },
      requires: 'поддерживающая доза кофеина цитрата 5–10 мг/кг',
      check: { all: [{ field: 'caffeine_maintenance_dose_mg_kg', op: 'gte', value: 5 }, { field: 'caffeine_maintenance_dose_mg_kg', op: 'lte', value: 10 }] },
      normativity: 'рекомендуется', marker: 'схема дозирования без модального слова',
      data: [req('caffeine_maintenance_dose_mg_kg', 'Кофеин, поддерживающая доза', 'мг/кг')],
      caveats: ['Снижение дозы с 10 до 5 мг/кг при ЧСС более 180 уд/мин правило не проверяет.'] }),
  ],
};
