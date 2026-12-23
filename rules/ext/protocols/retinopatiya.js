// Ретинопатия недоношенных — клинический протокол №166 от 05.08.2022. Цитаты дословно из текста протокола (база neo-pro).
// Сроки первого скринингового осмотра. Сам факт скрининга у ребёнка из группы риска правилом не проверяется: история может
// закончиться (перевод, выписка) раньше срока осмотра.
'use strict';
const { rule, req } = require('../common.js');
module.exports = {
  protocol: 'retinopatiya', prefix: 'ROP',
  data_dictionary: {
    rop_exam_dates: { description: 'Даты осмотров глазного дна (офтальмолог)', unit: 'дата', type: 'list', record_format: 'ГГГГ-ММ-ДД', since: 'ext-0.1' },
    rop_first_exam_age_days: { description: 'Постнатальный возраст при первом осмотре глазного дна, полных суток (вычисляется по датам)', unit: 'сут', type: 'derived', derived_from: ['birth_at', 'rop_exam_dates'], since: 'ext-0.1' },
    rop_first_exam_pma_weeks: { description: 'Постконцептуальный возраст при первом осмотре, недели (вычисляется: срок гестации + возраст)', unit: 'нед', type: 'derived', derived_from: ['gestational_age_weeks', 'birth_at', 'rop_exam_dates'], since: 'ext-0.1' },
  },
  rules: [
    rule({ id: 'ROP-001', section: 'Скрининг → первый скрининговый осмотр',
      quotes: ['Первый скрининговый осмотр глазного дна осуществляется: - на 30-31 неделе ПКВ у недоношенных новорожденных со сроком гестации менее 27 недель; - на 4 неделе постнатального возраста у недоношенных новорожденных со сроком гестации ≥ 27 недель.'],
      applies: 'недоношенный, записаны дата рождения и осмотры глазного дна', when: { all: [{ field: 'gestational_age_weeks', op: 'lt', value: 37 }, { field: 'rop_exam_dates', op: 'present' }] },
      requires: 'первый осмотр: срок <27 нед — на 30–31 неделе ПКВ; срок ≥27 нед — на 4-й неделе жизни (21–27 полных суток)',
      parts: [
        { part_id: 'lt27', description: 'срок менее 27 недель — 30–31 неделя ПКВ', applicability: { description: 'срок гестации менее 27 недель', condition: { field: 'gestational_age_weeks', op: 'lt', value: 27 } },
          check: { all: [{ field: 'rop_first_exam_pma_weeks', op: 'gte', value: 30 }, { field: 'rop_first_exam_pma_weeks', op: 'lt', value: 32 }] } },
        { part_id: 'ge27', description: 'срок 27 недель и более — 4-я неделя постнатального возраста', applicability: { description: 'срок гестации 27 недель и более', condition: { field: 'gestational_age_weeks', op: 'gte', value: 27 } },
          check: { all: [{ field: 'rop_first_exam_age_days', op: 'gte', value: 21 }, { field: 'rop_first_exam_age_days', op: 'lte', value: 27 }] } },
      ],
      normativity: 'обязательно', marker: 'без модального слова («осуществляется»)',
      data: [req('gestational_age_weeks', 'Гестационный возраст', 'недели'), req('birth_at', 'Дата рождения', 'дата'), req('rop_exam_dates', 'Даты осмотров глазного дна', 'дата')],
      caveats: ['Возраст считается по календарным датам: 4-я неделя жизни — 21–27 полных суток (обе трактовки счёта суток дают одно и то же).', 'Кратность повторных осмотров правило не проверяет.'],
      ambiguities: [{ text: 'ПКВ считается как срок гестации в целых неделях плюс возраст; дни сверх целых недель срока в записи обычно не указаны — у границы 30/32 недель возможна ошибка до 6 суток.' }] }),
  ],
};
