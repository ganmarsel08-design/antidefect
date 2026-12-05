# Матрица 249 значений: исходный SHA 13a21b3 ↔ текущая программа

Создано `node engine/test/tools/matrix-249.js --write`; проверяется в тесте `stage8-matrix-249.test.js` (`--check`). Только синтетические данные (эталон уровня 1 этапа 7, sha256 `904a3f7d89a97549…`). Эталон, пороги и тесты этапа 7 не менялись. Это техническая сверка, не клинический допуск.

## Итог
- Значений эталона: **249** (из них динамика: элементов 3).
- Исходный SHA совпадает с эталоном: 249/249; текущая программа: 246/249.
- Поэлементно одинаковы у двух версий и равны эталону: **242**.
- Расхождения ровно по записанным несовместимостям: **7**.
- Неожиданные расхождения: **0**.
- Записанные несовместимости, не найденные в матрице: нет.
- Истории, где лишние значения (вне эталона) различаются: нет.

Сравниваются значение, варианты, динамика (значение, время, дата, фрагмент элемента) и точные фрагменты с позициями. Тип времени (`time_basis`) есть только у текущей программы (контракт 0.8) и в сравнение версий не входит; он выписан в таблицу ниже.

## Расхождения
| История | Поле | Класс | Исходный SHA | Текущая | Отличается |
|---|---|---|---|---|---|
| СИН-НЭК-03 | `antibiotics_started` | expected:S8-5 | ok | нет значения | присутствие |
| СИН-СЕП-01 | `sample_site` | expected:S8-1 | ok | нет значения | присутствие |
| СИН-СЕП-01 | `benzylpenicillin_prescribed_at` | expected:S8-6 | ok | ok | фрагменты |
| СИН-СЕП-01 | `gentamicin_prescribed_at` | expected:S8-6 | ok | ok | фрагменты |
| СИН-СЕП-03 | `benzylpenicillin_prescribed_at` | expected:S8-6 | ok | ok | фрагменты |
| СИН-СЕП-03 | `gentamicin_prescribed_at` | expected:S8-6 | ok | ok | фрагменты |
| СИН-СЕП-03 | `immunoglobulin_given` | expected:S8-2 | ok | нет значения | присутствие |

## Тип времени у текущей программы (значения со временем)
| История | Поле | Элемент | Время | Тип времени |
|---|---|---|---|---|
| СИН-РДС-01 | `blood_culture_drawn_at` | — | 2026-03-02T07:30+05:00 | event_time |
| СИН-РДС-01 | `first_abx_dose_administered_at` | — | 2026-03-02T07:50+05:00 | event_time |
| СИН-РДС-01 | `culture_result_at` | — | 2026-03-04T08:00+05:00 | document_time |
| СИН-РДС-01 | `sbi_excluded_at` | — | 2026-03-04T08:00+05:00 | document_time |
| СИН-РДС-01 | `antibiotics_stopped_at` | — | 2026-03-04T10:00+05:00 | document_time |
| СИН-РДС-03 | `first_abx_dose_administered_at` | — | 2026-03-18T14:30+05:00 | event_time |
| СИН-НЭК-01 | `nec_suspected_at` | — | 2026-04-13T10:20+05:00 | document_time |
| СИН-НЭК-01 | `nec_onset_at` | — | 2026-04-13T10:20+05:00 | unknown |
| СИН-НЭК-01 | `enteral_feeding_stopped_at` | — | 2026-04-13T10:30+05:00 | document_time |
| СИН-НЭК-01 | `ng_tube_placed_at` | — | 2026-04-13T10:40+05:00 | document_time |
| СИН-НЭК-01 | `uvc_removed_at` | — | 2026-04-13T11:30+05:00 | event_time |
| СИН-НЭК-01 | `abx_course_started_at` | — | 2026-04-13T11:00+05:00 | unknown |
| СИН-НЭК-01 | `metronidazole_given_at` | — | 2026-04-13T11:00+05:00 | document_time |
| СИН-НЭК-01 | `nec_confirmed_at` | — | 2026-04-13T14:00+05:00 | document_time |
| СИН-НЭК-01 | `nec_diagnosed_at` | — | 2026-04-13T14:00+05:00 | document_time |
| СИН-НЭК-01 | `surgeon_consult_at` | — | 2026-04-13T15:00+05:00 | document_time |
| СИН-НЭК-01 | `gi_passage_restored` | 1 | 2026-04-20T09:00+05:00 | document_time |
| СИН-НЭК-01 | `gi_passage_restored_at` | — | 2026-04-20T09:00+05:00 | document_time |
| СИН-НЭК-01 | `enteral_feeding_resumed_at` | — | 2026-04-20T09:00+05:00 | document_time |
| СИН-НЭК-01 | `abx_course_ended_at` | — | 2026-04-23T11:00+05:00 | document_time |
| СИН-НЭК-02 | `nec_suspected_at` | — | 2026-05-16T08:00+05:00 | document_time |
| СИН-НЭК-02 | `nec_onset_at` | — | 2026-05-16T08:00+05:00 | unknown |
| СИН-НЭК-02 | `nec_diagnosed_at` | — | 2026-05-16T12:30+05:00 | document_time |
| СИН-НЭК-02 | `nec_confirmed_at` | — | 2026-05-16T12:30+05:00 | document_time |
| СИН-НЭК-02 | `abx_course_started_at` | — | 2026-05-16T13:00+05:00 | unknown |
| СИН-НЭК-02 | `deterioration_at` | — | 2026-05-18T22:00+05:00 | document_time |
| СИН-НЭК-02 | `enteral_feeding_resumed_at` | — | 2026-05-19T09:00+05:00 | document_time |
| СИН-НЭК-02 | `abx_course_ended_at` | — | 2026-05-23T13:00+05:00 | document_time |
| СИН-НЭК-03 | `gi_passage_restored` | 2 | 2026-06-10T16:00+05:00 | document_time |
| СИН-НЭК-03 | `surgeon_consult_at` | — | 2026-06-08T18:00+05:00 | document_time |
| СИН-НЭК-03 | `gi_passage_restored_at` | — | 2026-06-10T16:00+05:00 | document_time |
| СИН-НЭК-03 | `enteral_feeding_resumed_at` | — | 2026-06-11T10:00+05:00 | document_time |
| СИН-СЕП-01 | `weight_measured_at` | — | 2026-07-03T05:10+05:00 | unknown |
| СИН-СЕП-01 | `sepsis_indication_identified_at` | — | 2026-07-03T08:10+05:00 | document_time |
| СИН-СЕП-01 | `blood_culture_drawn_at` | — | 2026-07-03T08:25+05:00 | unknown |
| СИН-СЕП-01 | `benzylpenicillin_prescribed_at` | — | 2026-07-03T08:30+05:00 | document_time |
| СИН-СЕП-01 | `gentamicin_prescribed_at` | — | 2026-07-03T08:30+05:00 | document_time |
| СИН-СЕП-01 | `first_abx_dose_administered_at` | — | 2026-07-03T08:45+05:00 | document_time |
| СИН-СЕП-01 | `abx_course_started_at` | — | 2026-07-03T08:45+05:00 | document_time |
| СИН-СЕП-01 | `abx_course_ended_at` | — | 2026-07-05T08:45+05:00 | document_time |
| СИН-СЕП-01 | `culture_result_at` | — | 2026-07-05T09:00+05:00 | document_time |
| СИН-СЕП-01 | `antibiotics_stopped_at` | — | 2026-07-05T09:00+05:00 | document_time |
| СИН-СЕП-02 | `sepsis_indication_identified_at` | — | 2026-08-13T02:00+05:00 | document_time |
| СИН-СЕП-02 | `first_abx_dose_administered_at` | — | 2026-08-13T02:40+05:00 | document_time |
| СИН-СЕП-02 | `abx_course_started_at` | — | 2026-08-13T02:40+05:00 | document_time |
| СИН-СЕП-02 | `blood_culture_drawn_at` | — | 2026-08-13T03:15+05:00 | unknown |
| СИН-СЕП-02 | `culture_result_at` | — | 2026-08-15T11:00+05:00 | document_time |
| СИН-СЕП-02 | `abx_course_ended_at` | — | 2026-08-22T02:40+05:00 | document_time |
| СИН-СЕП-03 | `weight_measured_at` | — | 2026-09-20T18:20+05:00 | unknown |
| СИН-СЕП-03 | `benzylpenicillin_prescribed_at` | — | 2026-09-21T09:00+05:00 | document_time |
| СИН-СЕП-03 | `gentamicin_prescribed_at` | — | 2026-09-21T09:00+05:00 | document_time |
| СИН-СЕП-03 | `first_abx_dose_administered_at` | — | 2026-09-21T09:30+05:00 | document_time |
| СИН-СЕП-03 | `abx_course_started_at` | — | 2026-09-21T09:30+05:00 | document_time |
