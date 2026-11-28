// Этап 8: строгий набор карточек браузерного сценария (ровно 8 ожидаемых имён, без пропуска и дубля). Только синтетика.
const EXPECTED = ['ТАБ-B5', 'ТАБ-G4', 'ТАБ-G9', 'RDS-008 противоречие', 'RDS-003 сведений нет', 'SEP-009-A2', 'SEP-010 осмотр', 'ИСП-T13а'];
function checkCards(scenarioNames, renderedNames) {
  const errs = [];
  const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  for (const [lbl, arr] of [['сценарий', scenarioNames], ['страница', renderedNames]]) {
    const dup = arr.filter((x, i) => arr.indexOf(x) !== i);
    if (dup.length) errs.push(`${lbl}: дубли ${JSON.stringify(dup)}`);
    const miss = EXPECTED.filter(x => !arr.includes(x)), extra = arr.filter(x => !EXPECTED.includes(x));
    if (miss.length) errs.push(`${lbl}: пропущены ${JSON.stringify(miss)}`);
    if (extra.length) errs.push(`${lbl}: лишние ${JSON.stringify(extra)}`);
    if (arr.length !== EXPECTED.length) errs.push(`${lbl}: ${arr.length} карточек, нужно ${EXPECTED.length}`);
  }
  if (!errs.length && !eq([...renderedNames].sort(), [...EXPECTED].sort())) errs.push('состав страницы ≠ ожидаемому');
  return { ok: errs.length === 0, errs };
}
module.exports = { EXPECTED, checkCards };
