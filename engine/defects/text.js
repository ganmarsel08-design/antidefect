/*
 * Антидефект — разбор текста карты: даты, время, числа, отрицания (русский и казахский).
 * Текст никогда не изменяется: все находки хранят позиции в исходной строке, поэтому цитата всегда дословная.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DefectText = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const L = '(?<![\\p{L}\\p{N}])', R = '(?![\\p{L}\\p{N}])';
  /** Регулярное выражение с границами слова для кириллицы. */
  const word = (src, flags = 'giu') => new RegExp(L + '(?:' + src + ')' + R, flags);
  const all = (re, s) => { const out = []; let m; const g = re.flags.includes('g') ? re : new RegExp(re.source, re.flags + 'g'); g.lastIndex = 0; while ((m = g.exec(s))) { out.push(m); if (!m[0]) g.lastIndex++; } return out; };
  const num = s => parseFloat(String(s).replace(/\s/g, '').replace(',', '.'));

  // ── Даты ─────────────────────────────────────────────────────────────────────
  const MONTHS = [['январ', 'қаңтар'], ['феврал', 'ақпан'], ['март', 'наурыз'], ['апрел', 'сәуір'], ['ма[йя]', 'мамыр'], ['июн', 'маусым'],
    ['июл', 'шілде'], ['август', 'тамыз'], ['сентябр', 'қыркүйек'], ['октябр', 'қазан'], ['ноябр', 'қараша'], ['декабр', 'желтоқсан']];
  const RU_M = MONTHS.map(m => m[0]).join('|'), KZ_M = MONTHS.map(m => m[1]).join('|');
  const monthOf = w => { const x = w.toLowerCase(); return MONTHS.findIndex(([a, b]) => new RegExp('^(?:' + a + '|' + b + ')', 'u').test(x)) + 1; };
  const dayNo = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 864e5);
  const validDate = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return m >= 1 && m <= 12 && d >= 1 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d && y >= 1900 && y <= 2100; };
  const fromDay = n => { const t = new Date(n * 864e5); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
  const p2 = n => String(n).padStart(2, '0');
  const fmtDay = n => { const t = fromDay(n); return `${p2(t.d)}.${p2(t.m)}.${t.y}`; };
  const weekday = n => new Date(n * 864e5).getUTCDay(); // 0 — воскресенье

  const UNIT_AFTER = /^\s*(?:%|°|‰|мг|мкг|г(?:\/|р)|гр|мл|л\/|л(?![\p{L}])|ммоль|мкмоль|ед|ме|см|мм|кг|раз|х\s?10|×|\*|[-–]\s?\d+[.,]\d+(?!\.))/iu;
  function findDates(text) {
    const out = [];
    const push = (m, y, mo, d, partial) => {
      if (y < 100) y += y <= 35 ? 2000 : 1900; // «12.05.61» — год рождения, а не будущее
      const s = m.index, e = s + m[0].length;
      if (out.some(o => s < o.end && e > o.start)) return;
      const ok = validDate(y || 2024, mo, d);
      out.push({ start: s, end: e, y, m: mo, d, partial: !!partial, valid: ok, day: ok && y ? dayNo(y, mo, d) : null });
    };
    for (const m of all(/(?<![\d.,/\-])(\d{4})-(\d{2})-(\d{2})(?![\d-])/gu, text)) push(m, +m[1], +m[2], +m[3]);
    for (const m of all(new RegExp('(?<!\\d)(\\d{4})[ \\t]*(?:ж(?:\\.|ыл\\p{L}*)?)?[ \\t]*[«"]?(\\d{1,2})[»"]?\\s+(' + KZ_M + ')\\p{L}*', 'giu'), text)) push(m, +m[1], monthOf(m[3]), +m[2]);
    for (const m of all(new RegExp('(?<![\\d.,])[«"]?(\\d{1,2})[»"]?\\s+(' + RU_M + '|' + KZ_M + ')\\p{L}*\\s+(\\d{4})(?!\\d)', 'giu'), text)) push(m, +m[3], monthOf(m[2]), +m[1]);
    for (const m of all(/(?<![\d.,/\-])(\d{1,2})([./\-])(\d{1,2})\2(\d{4}|\d{2})(?![\d])(?![.,/\-]\d)/gu, text)) {
      const d = +m[1], mo = +m[3];
      if (d > 39 || mo > 19 || (m[4].length === 2 && (m[2] !== '.' && m[2] !== '/'))) continue;
      if (m[4].length === 4 && (+m[4] < 1900 || +m[4] > 2100)) continue;
      if (m[4].length === 2 && m[2] === '/' && UNIT_AFTER.test(text.slice(m.index + m[0].length, m.index + m[0].length + 12))) continue;
      push(m, +m[4], mo, d);
    }
    for (const m of all(new RegExp('(?<![\\d.,])[«"]?(\\d{1,2})[»"]?\\s+(' + RU_M + '|' + KZ_M + ')(?:я|а|й|е|ь|да|де|та|те)?(?!\\p{L})', 'giu'), text)) push(m, 0, monthOf(m[2]), +m[1], true);
    // «05.03.» и «05.03» без года — только там, где это не может быть десятичной дробью или временем.
    for (const m of all(/(?<![\d.,/:\-–])(\d{1,2})\.(\d{2})(\.)?(?![\d:])/gu, text)) {
      const d = +m[1], mo = +m[2]; if (d < 1 || d > 31 || mo < 1 || mo > 12) continue;
      const s = m.index, e = s + m[0].length, before = text.slice(Math.max(0, s - 24), s), after = text.slice(e, e + 14);
      if (!m[3] && UNIT_AFTER.test(after)) continue;
      const lineStart = /(?:^|\n)[ \t|•*\-–]*$/u.test(before), dot = !!m[3] && !/^\d/.test(after);
      const prep = /(?:^|[^\p{L}])(?:от|за|с|со|по|до|на|дата|дни|күні|бастап)\s*$/iu.test(before);
      const time = /^\s*(?:г\.?,?\s*)?(?:в\s+)?\d{1,2}(?:[:.\-]|\s*ч\.?\s*)\d{2}(?!\d)/u.test(after);
      const sep = /^\s*(?:[|–—\t-]|г\.)/u.test(after);
      if ((lineStart && (dot || time || sep || /^\s+\p{L}/u.test(after))) || (time && m[1].length === 2) || (prep && (dot || m[1].length === 2) && !/^\s*(?:ч|мин|час|сағ)/u.test(after))) push(m, 0, mo, d, true);
    }
    out.sort((a, b) => a.start - b.start);
    // Год для дат без года: ближайшая по тексту полная дата, год выбирается так, чтобы разрыв был наименьшим.
    const full = out.filter(o => !o.partial && o.valid);
    for (const o of out) if (o.partial && o.valid) {
      let best = null; for (const f of full) if (!best || Math.abs(f.start - o.start) < Math.abs(best.start - o.start)) if (!f.birthLike) best = f;
      if (!best) { o.day = null; continue; }
      let pick = null; for (const y of [best.y - 1, best.y, best.y + 1]) if (validDate(y, o.m, o.d)) { const g = Math.abs(dayNo(y, o.m, o.d) - best.day); if (!pick || g < pick.g) pick = { y, g }; }
      if (pick) { o.y = pick.y; o.day = dayNo(pick.y, o.m, o.d); }
    }
    return out;
  }

  // ── Время ────────────────────────────────────────────────────────────────────
  const DUR = /(?:через|кажд\p{L}*|в\s+течение|длительн\p{L}*|продолжительн\p{L}*|безводн\p{L}*|период\p{L}*|спустя|за|возраст\p{L}*|жизни|ішінде|сайын|кейін)[^\n.;]{0,18}$/iu;
  function findTimes(text, dates) {
    const out = [], dd = dates || findDates(text);
    const inDate = (s, e) => dd.some(d => s < d.end && e > d.start);
    const push = (m, h, mi) => { const s = m.index, e = s + m[0].length; if (inDate(s, e) || out.some(o => s < o.end && e > o.start)) return; out.push({ start: s, end: e, h, mi, valid: h <= 24 && mi <= 59 && !(h === 24 && mi > 0), min: h * 60 + mi }); };
    for (const m of all(/(?<![\d:.,/])(\d{1,2}):(\d{2})(?::\d{2})?(?!\d|:\d)/gu, text)) {
      const before = text.slice(Math.max(0, m.index - 14), m.index);
      if (/(?:i\s*:\s*e|и\s*:\s*э|соотношени\p{L}*|титр\p{L}*|развед\p{L}*)[^\n]{0,6}$/iu.test(before)) continue;
      push(m, +m[1], +m[2]);
    }
    for (const m of all(/(?<![\d.,])(\d{1,2})\s*(?:часов|часа|час|ч\.?|сағат|сағ\.?)\s*(\d{1,2})\s*(?:минут\p{L}*|мин\p{L}*\.?|м\.?)(?!\p{L})/giu, text)) if (!DUR.test(text.slice(Math.max(0, m.index - 40), m.index))) push(m, +m[1], +m[2]);
    for (const m of all(/(?<![\d.,/:\-–])(\d{1,2})([.\-])(\d{2})(?!\d|[.,/\-]\d|\s*(?:%|мг|мл|г\/|кг|см|мм|л\/|ммоль|мкмоль|сут|нед|лет|ед))/giu, text)) {
      const h = +m[1], mi = +m[3]; if (h > 24 || mi > 59) continue;
      const s = m.index, before = text.slice(Math.max(0, s - 24), s), after = text.slice(s + m[0].length, s + m[0].length + 8);
      const afterDate = dd.some(d => d.end <= s && s - d.end <= 8 && /^[\s,г.жв|–—-]*$/iu.test(text.slice(d.end, s)));
      const prep = /(?:время|в|с|до|к|на|сағат|уақыты|начал\p{L}*|оконч\p{L}*|начало|окончание)[\s:–-]*$/iu.test(before);
      const unit = /^\s*(?:ч(?:ас\p{L}*)?\.?|сағ\p{L}*)(?!\p{L})/iu.test(after);
      if (afterDate || (prep && unit) || (unit && m[1].length === 2) || (/(?:время|уақыты)[^\n\d]{0,14}$/iu.test(before) && m[1].length === 2)) push(m, h, mi);
    }
    // «06.02.2026 г. 9 ч.» — час сразу после даты
    for (const m of all(/(?<![\d.,])(\d{1,2})\s*(?:часов|часа|час|ч)(?!\p{L}|\s*\d)/giu, text)) if (+m[1] <= 24 && dd.some(d => d.end <= m.index && m.index - d.end <= 6 && /^[\s,г.]*$/iu.test(text.slice(d.end, m.index)))) push(m, +m[1], 0);
    // «в 8 ч», «в 14 часов»
    for (const m of all(/(?<![\p{L}\d])в\s+(\d{1,2})\s*(?:часов|часа|час|ч)(?![\p{L}])/giu, text)) if (+m[1] <= 24) push(m, +m[1], 0);
    return out.sort((a, b) => a.start - b.start);
  }

  // ── Отрицание и неопределённость ─────────────────────────────────────────────
  const clauseBounds = (text, s, e, max = 90) => {
    let a = s, b = e;
    while (a > 0 && s - a < max && !/[;\n|]/.test(text[a - 1]) && !(/[.!?]/.test(text[a - 1]) && /\s/.test(text[a] || ' ') && !/(?:^|[\s(])\p{L}{1,3}\.$/u.test(text.slice(Math.max(0, a - 5), a)))) a--;
    while (b < text.length && b - e < max && !/[;\n|]/.test(text[b]) && !(/[.!?]/.test(text[b]) && (b + 1 >= text.length || /\s/.test(text[b + 1])))) b++;
    return [a, b];
  };
  const NEG_BEFORE = /(?<![\p{L}])(?:не|нет|без|ни|отрица\p{L}*|исключ[её]н\p{L}*|исключа\p{L}*|отсутств\p{L}*|снят\p{L}*|нет\s+данных\s+за|данных\s+за)(?:\s+[\p{L}\-«»]+){0,4}\s*[«"(]?$/iu;
  const NEG_AFTER = /^[\s»")]*(?:[\p{L}\-/]+\s+){0,4}?(?:не(?!\s+исключ)(?:\s+(?:было|были|был|была))?\s*(?:выяв|обнар|подтв|получ|провод|отмеч|опред|наблюд|наход|требу|показ|примен|назнач|установ|имеет|нужд|регистр|слыш|пальп|диагн|оформ|подпис|вв[её]д|выполн|указ|взят|сдан)|нет(?!\p{L})|отсутству|исключ[её]н|исключа|отрица|снят(?!ие)|жоқ|емес|анықталма|байқалма|болма|алынба|жасалма|жүргізілме|теріс)/iu;
  function negated(text, s, e) {
    const [a, b] = clauseBounds(text, s, e);
    const before = text.slice(a, s), after = text.slice(e, b);
    const pre = NEG_BEFORE.exec(before);
    if (pre && !/не\s+исключ\p{L}*[^,;]*$/iu.test(before) && !/,\s*(?:но|а|однако)\s/iu.test(pre[0])) return true;
    const cut = after.split(/,\s*(?:но|а|однако|при\s+этом)\s/iu)[0];
    return NEG_AFTER.test(cut) && !/^[^,;]{0,25}не\s+исключ/iu.test(cut);
  }
  const UNSURE = /(?:подозр\p{L}*|вероятн\p{L}*|возможн\p{L}*|риск\p{L}*|угроз\p{L}*|угрожа\p{L}*|не\s+исключ\p{L}*|исключить|под\s+вопросом|дифференц\p{L}*|дифдиагноз\p{L}*|д\/д|наблюдение\s+по|профилактик\p{L}*|с\s+целью|скрининг\p{L}*|күдік\p{L}*|қауіп\p{L}*|мүмкін)/iu;
  const unsure = (text, s, e) => { const [a, b] = clauseBounds(text, s, e, 60); return UNSURE.test(text.slice(a, s)) || /^[^,;\n]{0,25}\?/u.test(text.slice(e, b + 1)) || /^[^,;\n]{0,30}(?:под\s+вопросом|күдік|не\s+исключ|исключить)/iu.test(text.slice(e, b)); };
  const MOTHER = /(?<!\p{L})(?:мат(?:ь|ери|ерью|ерин\p{L}*)|мама|мамы|у\s+матери|роженниц\p{L}*|роженица|беременн\p{L}*|ана(?:сы|сының|сында|ның)|жүктілік\p{L}*|отец|отца|әкесі\p{L}*|донор\p{L}*|брат\p{L}*|сестр[аы]|сиблинг\p{L}*|семейн\p{L}*)(?!\p{L})/iu;

  return { L, R, word, all, num, findDates, findTimes, dayNo, fromDay, fmtDay, weekday, validDate, clauseBounds, negated, unsure, MOTHER };
}));
