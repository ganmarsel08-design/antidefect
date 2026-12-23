// Парентеральное питание новорождённых — клинический протокол №185 от 28.07.2023. Цитаты дословно из текста протокола (база neo-pro).
// Нормы «в первый день жизни» и «со 2-го дня жизни» правилами пока не проверяются: нужен счёт суток жизни (решение 01.12, обе
// трактовки) и запись дозы по суткам. Таблица 2 (глюкоза, мг/кг/мин) в тексте базы передана с нарушенной вёрсткой.
'use strict';
const { rule, req } = require('../common.js');
module.exports = {
  protocol: 'parenteralnoe-pitanie', prefix: 'PAR',
  data_dictionary: {
    parenteral_amino_acids_g_kg_day: { description: 'Аминокислоты парентерально, суточные дозы из записей', unit: 'г/кг/сут', type: 'list', record_format: 'число', since: 'ext-0.1' },
    amino_acids_max_g_kg_day: { description: 'Наибольшая записанная суточная доза аминокислот (вычисляется)', unit: 'г/кг/сут', type: 'derived', derived_from: ['parenteral_amino_acids_g_kg_day'], since: 'ext-0.1' },
    body_weights_g: { description: 'Масса тела в записях после рождения', unit: 'г', type: 'list', record_format: 'число', since: 'ext-0.1' },
    weight_loss_max_percent: { description: 'Наибольшая убыль массы от массы при рождении, % (вычисляется)', unit: '%', type: 'derived', derived_from: ['birth_weight_g', 'body_weights_g'], since: 'ext-0.1' },
  },
  rules: [
    rule({ id: 'PAR-001', section: 'Обеспечение потребности в белке',
      quotes: ['У недоношенных детей парентеральное введение аминокислот выше 3,5 г/кг/сут следует назначать только в рамках клинических испытаний.'],
      applies: 'недоношенный (<37 нед), записана суточная доза аминокислот', when: { all: [{ field: 'gestational_age_weeks', op: 'lt', value: 37 }, { field: 'parenteral_amino_acids_g_kg_day', op: 'present' }] },
      requires: 'аминокислоты парентерально не выше 3,5 г/кг/сут (вне клинических испытаний)',
      check: { field: 'amino_acids_max_g_kg_day', op: 'lte', value: 3.5 },
      normativity: 'обязательно', marker: '«следует … только»', evidence: 'LOE 2+, RG 0',
      data: [req('parenteral_amino_acids_g_kg_day', 'Аминокислоты парентерально', 'г/кг/сут'), req('gestational_age_weeks', 'Гестационный возраст', 'недели')],
      caveats: ['Участие в клиническом испытании правило не распознаёт — его отмечает врач.'] }),
    rule({ id: 'PAR-002', section: 'Изменения массы тела → период транзиторной убыли массы (фаза I)',
      quotes: ['У доношенных новорожденных постнатальная потеря веса происходит в течение первых 2-5 дней жизни и не должна превышать 10% массы тела при рождении'],
      applies: 'доношенный (≥37 нед), записаны масса при рождении и масса тела после рождения', when: { all: [{ field: 'gestational_age_weeks', op: 'gte', value: 37 }, { field: 'birth_weight_g', op: 'present' }, { field: 'body_weights_g', op: 'present' }] },
      requires: 'убыль массы не более 10% массы при рождении',
      check: { field: 'weight_loss_max_percent', op: 'lte', value: 10 },
      normativity: 'обязательно', marker: '«не должна превышать»', evidence: 'LoE 2+, RG 0',
      data: [req('birth_weight_g', 'Масса при рождении', 'г'), req('body_weights_g', 'Масса тела после рождения', 'г'), req('gestational_age_weeks', 'Гестационный возраст', 'недели')],
      caveats: ['Для ОНМТ/ЭНМТ протокол называет адекватной убыль 7–10% — правило её не проверяет.'] }),
  ],
};
