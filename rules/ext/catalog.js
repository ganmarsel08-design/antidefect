// Перечень протоколов РК для экрана 1 (источник для rules/protocols-catalog.json; JSON собирается rules/build/build-ext.js).
// Номер, дата, статус реестра берутся из registry/protocols-registry.json; здесь — только подпись, группа и пометка редакции.
// Пометка редакции — техническая (по дате и по наличию в реестре более новой редакции), не подтверждение действия протокола:
// статус «действует» ставит только эксперт (registry active_status_policy).
'use strict';
const OLD = 'редакция до 2018 г. — проверьте, нет ли более новой';
module.exports = {
  groups: [['resus', 'Реанимация и стабилизация'], ['resp', 'Дыхание'], ['blood', 'Кровь и желтуха'], ['inf', 'Инфекции'], ['gi', 'Питание и ЖКТ'],
    ['neuro', 'Неврология'], ['endo', 'Обмен и эндокринология'], ['surg', 'Хирургия и пороки'], ['care', 'Выхаживание и скрининг']],
  // value — значение флажка; для трёх пилотных протоколов сохранены прежние значения ('РДС', 'НЭК', 'Сепсис').
  protocols: [
    { id: 'reanimaciya-novorozhdennyh', value: 'Реанимация', label: 'Реанимация новорождённых', group: 'resus' },
    { id: 'asfiksiya-pri-rozhdenii', value: 'Асфиксия', label: 'Асфиксия при рождении', group: 'resus' },
    { id: 'reanimaciya-nedonoshennyh-detey', value: 'Реанимация недоношенных', label: 'Реанимация недоношенных', group: 'resus',
      edition_note: 'в шапке — протокол медицинской реабилитации 2015 г.; по реанимации есть «Реанимация новорождённых» №180/2023' },
    { id: 'gipotermiya-lechebnaya', value: 'Лечебная гипотермия', label: 'Лечебная гипотермия', group: 'resus', edition_note: OLD },
    { id: 'gipotermiya-cepochka', value: 'Тепловая цепочка', label: 'Гипотермия (тепловая цепочка)', group: 'resus', edition_note: OLD },
    { id: 'rds', value: 'РДС', label: 'РДС', group: 'resp', prefix: 'RDS', db: 'pilot', edition_note: OLD },
    { id: 'bld', value: 'БЛД', label: 'БЛД', group: 'resp' },
    { id: 'vrozhdennaya-pnevmoniya', value: 'Врождённая пневмония', label: 'Врождённая пневмония', group: 'resp', edition_note: OLD },
    { id: 'stoykoe-fetalnoe-kroobraschenie', value: 'ПЛГН', label: 'ПЛГН (стойкое фетальное кровообращение)', group: 'resp', edition_note: OLD },
    { id: 'neonatalnaya-zheltuha', value: 'Желтуха', label: 'Неонатальная желтуха', group: 'blood' },
    { id: 'gbn', value: 'ГБН', label: 'ГБН', group: 'blood' },
    { id: 'ispolzovanie-preparatov-donorskoy-krovi', value: 'Препараты крови', label: 'Препараты донорской крови', group: 'blood' },
    { id: 'policitemiya', value: 'Полицитемия', label: 'Полицитемия', group: 'blood', edition_note: OLD },
    { id: 'gemorragicheskaya-bolezn', value: 'Геморрагическая болезнь', label: 'Геморрагическая болезнь', group: 'blood', newer: 'gemorragicheskaya-bolezn-2026' },
    { id: 'sepsis', value: 'Сепсис', label: 'Сепсис', group: 'inf', prefix: 'SEP', db: 'pilot' },
    { id: 'cmv', value: 'ЦМВ', label: 'ЦМВ-инфекция', group: 'inf' },
    { id: 'nek', value: 'НЭК', label: 'НЭК', group: 'gi', prefix: 'NEC', db: 'pilot' },
    { id: 'nek-pediatriya', value: 'НЭК 2021', label: 'Язвенно-некротический энтероколит №154/2021', group: 'gi',
      edition_note: 'более ранняя редакция; правила НЭК — по №185/2023' },
    { id: 'enteralnoe-pitanie', value: 'Энтеральное питание', label: 'Энтеральное питание', group: 'gi' },
    { id: 'parenteralnoe-pitanie', value: 'Парентеральное питание', label: 'Парентеральное питание', group: 'gi' },
    { id: 'gie', value: 'ГИЭ', label: 'ГИЭ', group: 'neuro', newer: 'gie-2026' },
    { id: 'rodovaya-travma', value: 'Родовая травма', label: 'Родовая травма (кефалогематома)', group: 'neuro', edition_note: OLD },
    { id: 'diabeticheskaya-fetopatiya', value: 'Диабетическая фетопатия', label: 'Диабетическая фетопатия', group: 'endo', edition_note: OLD },
    { id: 'giperammoniemiya', value: 'Гипераммониемия', label: 'Гипераммониемия', group: 'endo' },
    { id: 'poroki-razvitiya-diafragmy', value: 'Пороки диафрагмы', label: 'Пороки развития диафрагмы', group: 'surg' },
    { id: 'krestcovookopchikovaya-teratoma', value: 'Тератома', label: 'Крестцово-копчиковая тератома', group: 'surg' },
    { id: 'uhod-za-malovesnymi', value: 'Уход за маловесными', label: 'Уход за маловесными', group: 'care' },
    { id: 'uhod-za-rebenkom', value: 'Уход за здоровым', label: 'Уход за здоровым новорождённым', group: 'care', edition_note: OLD },
    { id: 'retinopatiya', value: 'Ретинопатия', label: 'Ретинопатия недоношенных', group: 'care' },
  ],
};
