// Перечень протоколов РК для экрана 1 (источник для rules/protocols-catalog.json; JSON собирается rules/build/build-ext.js).
// Номер, дата, статус реестра берутся из registry/protocols-registry.json; здесь — только подпись, группа и пометка редакции.
// Пометка редакции — техническая (по дате и по наличию в реестре более новой редакции), не подтверждение действия протокола:
// статус «действует» ставит только эксперт (registry active_status_policy).
'use strict';
const OLD = 'редакция до 2018 г. — проверьте, нет ли более новой';
module.exports = {
  groups: [['resus', 'Реанимация и стабилизация'], ['resp', 'Дыхание'], ['blood', 'Кровь и желтуха'], ['inf', 'Инфекции'], ['gi', 'Питание и ЖКТ'],
    ['neuro', 'Неврология'], ['endo', 'Обмен и эндокринология'], ['surg', 'Хирургия и пороки'], ['care', 'Выхаживание и скрининг']],
  // no_rules_reason — почему правила по протоколу не подключены (показывается на экране 1, на экране карточек и в выгрузке).
  // value — значение флажка; для трёх пилотных протоколов сохранены прежние значения ('РДС', 'НЭК', 'Сепсис').
  protocols: [
    { id: 'reanimaciya-novorozhdennyh', value: 'Реанимация', label: 'Реанимация новорождённых', group: 'resus' },
    { id: 'asfiksiya-pri-rozhdenii', value: 'Асфиксия', label: 'Асфиксия при рождении', group: 'resus' },
    { id: 'reanimaciya-nedonoshennyh-detey', no_rules_reason: 'требования по реанимации проверяются по «Реанимации новорождённых» №180/2023 (правила подключены)', value: 'Реанимация недоношенных', label: 'Реанимация недоношенных', group: 'resus',
      edition_note: 'в шапке — протокол медицинской реабилитации 2015 г.; по реанимации есть «Реанимация новорождённых» №180/2023' },
    { id: 'gipotermiya-lechebnaya', no_rules_reason: 'лечебная гипотермия проверяется по «Асфиксии при рождении» №180/2023 (ASF-002–005); редакция 2014 г. расходится с ней по целевой температуре; 04.12.2026 по умолчанию принято проверять только по редакции 2023 г. (врач может пересмотреть)', value: 'Лечебная гипотермия', label: 'Лечебная гипотермия', group: 'resus', edition_note: OLD },
    { id: 'gipotermiya-cepochka', no_rules_reason: 'требования — к уходу в родильном зале и дома; числовых требований, проверяемых по истории стационара, нет', value: 'Тепловая цепочка', label: 'Гипотермия (тепловая цепочка)', group: 'resus', edition_note: OLD },
    { id: 'rds', value: 'РДС', label: 'РДС', group: 'resp', prefix: 'RDS', db: 'pilot', edition_note: OLD },
    { id: 'bld', value: 'БЛД', label: 'БЛД', group: 'resp' },
    { id: 'vrozhdennaya-pnevmoniya', no_rules_reason: 'редакция 2014 г.; дозы антибиотиков пересекаются с действующим протоколом «Сепсис» (пилот); 04.12.2026 по умолчанию принято старую редакцию не подключать (врач может пересмотреть)', value: 'Врождённая пневмония', label: 'Врождённая пневмония', group: 'resp', edition_note: OLD },
    { id: 'stoykoe-fetalnoe-kroobraschenie', no_rules_reason: 'дозы препаратов — в таблице, вёрстка которой в тексте базы нарушена; подключение после сверки с PDF', value: 'ПЛГН', label: 'ПЛГН (стойкое фетальное кровообращение)', group: 'resp', edition_note: OLD },
    { id: 'neonatalnaya-zheltuha', value: 'Желтуха', label: 'Неонатальная желтуха', group: 'blood' },
    { id: 'gbn', value: 'ГБН', label: 'ГБН', group: 'blood' },
    { id: 'ispolzovanie-preparatov-donorskoy-krovi', value: 'Препараты крови', label: 'Препараты донорской крови', group: 'blood' },
    { id: 'policitemiya', value: 'Полицитемия', label: 'Полицитемия', group: 'blood', edition_note: OLD },
    { id: 'gemorragicheskaya-bolezn', no_rules_reason: 'нужен текст новой редакции №262/2026', value: 'Геморрагическая болезнь', label: 'Геморрагическая болезнь', group: 'blood', newer: 'gemorragicheskaya-bolezn-2026' },
    { id: 'sepsis', value: 'Сепсис', label: 'Сепсис', group: 'inf', prefix: 'SEP', db: 'pilot' },
    { id: 'cmv', value: 'ЦМВ', label: 'ЦМВ-инфекция', group: 'inf' },
    { id: 'nek', value: 'НЭК', label: 'НЭК', group: 'gi', prefix: 'NEC', db: 'pilot' },
    { id: 'nek-pediatriya', no_rules_reason: 'НЭК проверяется по действующему протоколу №185/2023 (пилот)', value: 'НЭК 2021', label: 'Язвенно-некротический энтероколит №154/2021', group: 'gi',
      edition_note: 'более ранняя редакция; правила НЭК — по №185/2023' },
    { id: 'enteralnoe-pitanie', value: 'Энтеральное питание', label: 'Энтеральное питание', group: 'gi' },
    { id: 'parenteralnoe-pitanie', value: 'Парентеральное питание', label: 'Парентеральное питание', group: 'gi' },
    { id: 'gie', no_rules_reason: 'нужен текст новой редакции №257/2026', value: 'ГИЭ', label: 'ГИЭ', group: 'neuro', newer: 'gie-2026' },
    { id: 'rodovaya-travma', no_rules_reason: 'требования — о диспансерном наблюдении после выписки; по истории стационара не проверяются', value: 'Родовая травма', label: 'Родовая травма (кефалогематома)', group: 'neuro', edition_note: OLD },
    { id: 'diabeticheskaya-fetopatiya', value: 'Диабетическая фетопатия', label: 'Диабетическая фетопатия', group: 'endo', edition_note: OLD },
    { id: 'giperammoniemiya', value: 'Гипераммониемия', label: 'Гипераммониемия', group: 'endo' },
    { id: 'poroki-razvitiya-diafragmy', value: 'Пороки диафрагмы', label: 'Пороки развития диафрагмы', group: 'surg' },
    { id: 'krestcovookopchikovaya-teratoma', no_rules_reason: 'обследование и хирургическое лечение без числовых сроков; требований, проверяемых по истории, нет', value: 'Тератома', label: 'Крестцово-копчиковая тератома', group: 'surg' },
    { id: 'uhod-za-malovesnymi', value: 'Уход за маловесными', label: 'Уход за маловесными', group: 'care' },
    { id: 'uhod-za-rebenkom', no_rules_reason: 'сестринский уход за здоровым ребёнком; требований, проверяемых по истории болезни, нет', value: 'Уход за здоровым', label: 'Уход за здоровым новорождённым', group: 'care', edition_note: OLD },
    { id: 'retinopatiya', value: 'Ретинопатия', label: 'Ретинопатия недоношенных', group: 'care' },
  ],
};
