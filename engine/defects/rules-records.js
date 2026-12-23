/* Антидефект — правила: обязательные записи (REC), переливание (TRN), операция (SUR), новорождённый (NEO), роды (OBS), летальный исход (KIL-03). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./engine.js'));
  else factory(root.DefectEngine);
}(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const reg = E.register, hm = E.hm;
  const DOC_REC = ['diary', 'adm', 'head', 'cons', 'consult', 'just', 'stageEpi', 'anesth', 'preop', 'pretransf', 'resus', 'transf', 'op'];
  const HEAD_RE = 'руководител\\p{L}*\\s+отделени\\p{L}*|завотд\\p{L}*|зав(?=\\s+отд)|зав(?:едующ\\p{L}*|\\.)(?!\\p{L})|и\\.?\\s?о\\.?\\s+зав\\p{L}*|меңгеруші\\p{L}*';
  const on = (c, day, types) => c.R.filter(r => r.day === day && (types || DOC_REC).includes(r.type));
  const listDays = (c, l, n = 12) => l.slice(0, n).map(c.T.fmtDay).join(', ') + (l.length > n ? ` и ещё ${l.length - n}` : '');
  /** Последняя дата, до которой должны идти записи. */
  const lastDay = c => c.end && c.end.day && !(c.F.adm && c.end.day < c.F.adm.day) ? c.end.day : Math.max(...c.doctorRecs.filter(r => r.day).map(r => r.day), c.F.adm ? c.F.adm.day : 0);

  /** Есть ли в тексте строка с этой датой, похожая на запись врача, даже если вид записи не распознан. */
  const EXAMWORD = /(?:осмотр|обход|қара(?:у|ды)|жалоб|шағым|состояни|жағдай|(?<!\p{L})сост\.|(?<!\p{L})(?:ЧСС|АД|АҚ|ЖСЖ|ЧДД|ТАЖ)(?!\p{L}))/iu;
  const lineOn = (c, day) => c.M.dates.some(d => { if (d.day !== day) return false; const ls = c.M.lineStart(d.start), le = c.M.lineEnd(d.end), line = c.text.slice(ls, le), r = c.M.recAt(d.start);
    if (d.start - ls > 45 || (r && ['orders', 'labs', 'epi', 'deathEpi', 'recom', 'consent', 'passport'].includes(r.type)) || /(?:отказ|согласи|келісім)/iu.test(line) || /^[^\n]{0,40}(?:поступ|түс|пост\.|выпис|шығ|рожд|туған|ОАК|ОАМ|БАК|анализ|талдау|назнач)/iu.test(line)) return false;
    // Короткая строка — заголовок: содержание записи стоит на следующей
    const body = line.length < 70 ? line + ' ' + c.text.slice(le + 1, c.M.lineEnd(Math.min(c.text.length, le + 1))) : line;
    return EXAMWORD.test(body); });
  /** Эпикриз выписки упомянут как заголовок, но не распознан как запись. */
  const epiTitle = c => c.find('(?:(?:выписн|заключительн)\\p{L}*\\s+|шығару\\p{L}*\\s+)?эпикриз\\p{L}*|выписка\\s+из').some(x => x.s - c.M.lineStart(x.s) < 45 && !/(?:предопер|предтранс|этапн|перевод|посмерт|алдын)/iu.test(c.text.slice(c.M.lineStart(x.s), x.e)));
  reg('REC-01', c => {
    const a = c.F.adm; if (!a || lineOn(c, a.day)) return;
    if (on(c, a.day, [...DOC_REC, 'newborn']).length) return;
    const adm = c.recs('adm'); if (adm.some(r => !r.day)) return;
    // Осмотр в первые часы, но уже после полуночи
    if (a.time && on(c, a.day + 1).some(r => r.time && r.time.min + 1440 - a.time.min <= 360)) return;
    const first = c.doctorRecs.filter(r => r.day && r.day >= a.day && r.type !== 'epi').sort((x, y) => x.day - y.day)[0];
    c.add('REC-01', { ev: [c.around(a.start, a.end), first && c.lab(c.head(first), 'первая найденная запись')], msg: `Поступление ${c.T.fmtDay(a.day)}. Осмотра с этой датой в тексте нет${first ? `, первая врачебная запись — ${c.T.fmtDay(first.day)}` : ''}.` });
  });

  /** Дата установления клинического диагноза и доказательство. */
  function clinical(c) {
    const cand = [];
    for (const r of c.recs('just')) if (r.day) cand.push({ day: r.day, ev: c.head(r) });
    for (const x of c.find('(?:клиническ\\p{L}*\\s+диагноз\\p{L}*|диагноз\\p{L}*\\s+клиническ\\p{L}*|клиникалық\\s+диагноз\\p{L}*|дата\\s+установления(?:\\s+(?:клиническ\\p{L}*\\s+)?диагноза)?|дата\\s+его\\s+установления)')) {
      const le = c.M.lineEnd(x.e), d = c.M.datesIn(x.e, Math.min(le, x.e + 60)).find(q => q.day && (/(?:установлен|выставлен|(?<!\p{L})от(?!\p{L})|дата|қойылған|күні)/iu.test(c.text.slice(x.s, q.start)) || /^[\s:(–—-]*$/u.test(c.text.slice(x.e, q.start))) && !/(?:поступ|рожден|выписк)/iu.test(c.text.slice(x.e, q.start)));
      const r = c.M.recAt(x.s);
      if (d) cand.push({ day: d.day, ev: c.around(x.s, d.end) });
      else if (r && r.day && ['diary', 'head', 'cons', 'adm'].includes(r.type) && !c.T.negated(c.text, x.s, x.e) && !/(?:не\s+установ|будет|после|для\s+(?:уточн|установ))/iu.test(c.around(x.s, x.e).quote)) cand.push({ day: r.day, ev: c.around(x.s, x.e) });
    }
    return cand.filter(x => !c.F.adm || x.day >= c.F.adm.day).sort((p, q) => p.day - q.day)[0] || null;
  }
  const JUST = '(?:обоснован|негіздем)\\p{L}*\\s*(?=[:–—\\t|])|основани[ея]\\s*(?=[:–—\\t|])|(?:учитывая|исходя\\s+из|принимая\\s+во\\s+внимание)[^\\n]{0,400}диагноз\\p{L}*|обосн\\p{L}*\\.\\s+(?:\\p{L}+\\.?\\s+){0,2}(?:диагн\\p{L}*|д-за|Ds)|обосновани\\p{L}*\\s+(?:(?:заключительн|клиническ|предварительн)\\p{L}*\\s+)*диагноз\\p{L}*|диагноз\\p{L}*(?:\\s+\\p{L}+){0,5}\\s+на\\s+основании|на\\s+основании\\s+(?:\\p{L}+[\\s,]+){0,14}(?:выставлен|установлен|сформулирован|поставлен)\\p{L}*|(?:выставлен|установлен|поставлен)\\p{L}*\\s+(?:\\p{L}+\\s+){0,2}диагноз\\p{L}*|диагноз\\p{L}*\\s+негізде\\p{L}*|негізінде\\s+(?:\\p{L}+\\s+){0,4}диагноз\\p{L}*|основанием\\s+для\\s+(?:постановки\\s+)?диагноза|диагноз\\p{L}*\\s+(?:(?:и\\s+(?:его\\s+)?)?обоснован|подтвержд[её]н)\\p{L}*|диагноз\\p{L}*\\s*[,и/]+\\s*обоснован\\p{L}*|диагноз[^\\n]*\\n(?:[^\\n]*\\n){0,2}\\s*обосновани[ея](?!\\p{L})';
  const DELAY = 'причин\\p{L}*\\s+(?:задержк|удлинен)\\p{L}*|задержк\\p{L}*\\s+(?:установлен|постановк|верификац)\\p{L}*|(?:диагноз\\p{L}*[^.\\n]{0,80})?(?:ожида\\p{L}*|в\\s+ожидании|после\\s+получения|в\\s+работе)[^.\\n]{0,60}(?:результат|посев|гистолог|исследован|заключен|анализ)\\p{L}*|клиническ\\p{L}*\\s+диагноз[^.\\n]{0,60}(?:не\\s+установлен|отложен|затрудн)|затруднени\\p{L}*[^.\\n]{0,40}(?:диагноз|верификац)|диагноз\\p{L}*[^.\\n]{0,60}(?:себеп|күтілуде|кешікт)';
  reg('REC-02', c => {
    const a = c.F.adm; if (!a || c.dayHospital) return;
    const limit = c.has('психиатр\\p{L}*\\s+(?:отделени|больниц|стационар)\\p{L}*') ? 10 : 3, due = c.addWorkdays(a.day, limit), cl = clinical(c);
    if (cl) {
      if (cl.day <= due) return;
      const delay = c.affirmed(DELAY) || c.find(DELAY).find(x => /не\s+установлен|отложен/iu.test(c.text.slice(x.s, x.e)));
      if (delay || c.affirmed('диагноз\\p{L}*\\s+(?:будет\\s+)?(?:выставлен|установлен|уточн[её]н|сформулирован)\\s+(?:после|по)\\s+(?:получени\\p{L}*\\s+)?(?:результат|гистолог|биопси|посев|заключени)\\p{L}*')) return;
      c.add('REC-02', { ev: [cl.ev, c.lab(c.around(a.start, a.end), 'дата поступления')], msg: `Поступление ${c.T.fmtDay(a.day)}, клинический диагноз — ${c.T.fmtDay(cl.day)}. Срок ${limit} рабочих дней истёк ${c.T.fmtDay(due)}; причина задержки не найдена.` });
      return;
    }
    if (lastDay(c) <= due || c.has(JUST) || c.has('клиническ\\p{L}*\\s+диагноз|диагноз\\p{L}*\\s+(?:заключительн\\p{L}*\\s+)?клиническ|клиникалық\\s+диагноз')) return;
    if (c.find(DELAY).length) return;
    c.add('REC-02', { cls: 'missing', ev: [c.around(a.start, a.end)], msg: `Клинический диагноз и его обоснование в тексте не найдены. Срок установления — до ${c.T.fmtDay(due)} (${limit} рабочих дня после поступления).`, title: 'Клинический диагноз не найден' });
  });
  reg('REC-03', c => {
    if (c.recs('just').length || c.affirmed(JUST)) return;
    const a = c.F.adm, cd = c.affirmed('клиническ\\p{L}*\\s+диагноз|диагноз\\p{L}*\\s+(?:заключительн\\p{L}*\\s+)?клиническ\\p{L}*|клиникалық\\s+диагноз');
    if (!cd) { // без клинического диагноза вообще сообщает REC-02
      return; }
    if (a && lastDay(c) - a.day < 1) return;
    c.add('REC-03', { ev: [c.around(cd.s, cd.e)], msg: 'Клинический диагноз указан, но запись с его обоснованием в тексте не найдена.' });
  });

  reg('REC-04', c => {
    const a = c.F.adm; if (!a || c.dayHospital || !c.recs('diary').length) return;
    const epi = c.R.filter(r => ['epi', 'deathEpi'].includes(r.type) && r.day).pop(), last = c.end && c.end.day && c.end.day >= a.day ? c.end.day - 1 : epi ? Math.min(epi.day - 1, lastDay(c)) : lastDay(c), have = new Set();
    for (const r of c.doctorRecs) if (r.day && r.type !== 'epi') have.add(r.day);
    for (let d = a.day + 1; d <= last && d - a.day < 400; d++) if (!have.has(d) && lineOn(c, d)) have.add(d);
    if (last - a.day > 400 || last <= a.day) return;
    const miss = []; for (let d = a.day + 1; d <= last; d++) if (!have.has(d)) miss.push(d);
    if (!miss.length) return;
    const ev = [], ds = c.recs(...DOC_REC).filter(r => r.day && r.date).sort((x, y) => x.day - y.day);
    const prev = [...ds].reverse().find(r => r.day < miss[0]), nx = ds.find(r => r.day > miss[0]);
    if (prev) ev.push(c.lab(c.head(prev), 'запись перед пропуском')); if (nx) ev.push(c.lab(c.head(nx), 'запись после пропуска'));
    if (!ev.length) ev.push(c.around(a.start, a.end));
    c.add('REC-04', { ev, msg: `Нет врачебных записей за ${miss.length === 1 ? 'дату' : 'даты'}: ${listDays(c, miss)}.`, title: miss.length === 1 ? 'Пропущена ежедневная запись врача' : undefined });
  });

  /** Тяжесть состояния в записи: 1 — тяжёлое, 2 — средней тяжести, 3 — удовлетворительное. */
  const states = (c, r) => {
    const out = [];
    for (const x of c.find('(?:состояни\\p{L}*|(?:общ\\.\\s*)?сост\\.)[^.;\\n]{0,60}?(крайне\\s+тяж\\p{L}*|ср(?:едн\\p{L}*|\\.)\\s*(?:степени\\s+)?тяжест\\p{L}*|средне-?\\s?тяж\\p{L}*|тяж[её]л\\p{L}*|удовл(?:етворительн\\p{L}*|\\.)|относительно\\s+удовл\\p{L}*)|жағдай\\p{L}*[^.;\\n]{0,50}?(өте\\s+ауыр|орташа?\\s+ауыр\\p{L}*|ауырлығы\\s+орташа|ауыр|қанағаттанарлық\\p{L}*)', r.start, r.end)) {
      const w = (x.m[1] || x.m[2]).toLowerCase(), seg = c.text.slice(x.s, x.e);
      if (/при\s+поступлении|на\s+момент\s+поступл|ранее|было\s|мат(?:ери|ь)|түскен/iu.test(seg + ' ') || c.M.isMother(x.s) || c.T.negated(c.text, x.e - w.length, x.e)) continue;
      out.push({ s: x.s, e: x.e, k: /^ср|орта/iu.test(w) ? 2 : /удовл|қанағ/iu.test(w) ? 3 : 1, stable: /стабильн|тұрақты/iu.test(c.text.slice(x.s, x.e + 30)) });
    }
    return out;
  };
  E.states = states;
  reg('REC-05', c => {
    if (c.recs('obs').length || c.has('лист\\p{L}*\\s+(?:(?:динамическ|почасов|ежечасн)\\p{L}*\\s+)?наблюдени\\p{L}*|(?:почасов|ежечасн)\\p{L}*\\s+(?:лист|карт|наблюден|монитор|отметк|запис)\\p{L}*|(?:сағат\\s+сайынғы|сағаттық)\\s+(?:бақылау|парақ)\\p{L}*|карт\\p{L}*\\s+(?:интенсивн\\p{L}*\\s+терапи|основн\\p{L}*\\s+показател)\\p{L}*|вкладн\\p{L}*\\s+лист\\p{L}*\\s+8(?!\\d)|бақылау\\s+парағы')) return;
    const l = c.doctorRecs.filter(r => r.day && r.time && !['epi', 'deathEpi'].includes(r.type)).map(r => ({ r, at: r.day * 1440 + r.time.min })).sort((a, b) => a.at - b.at), gaps = [];
    const icu = c.profile.includes('icu');
    for (let i = 0; i + 1 < l.length; i++) {
      const st = states(c, l[i].r); if (!st.length || st.some(x => x.k === 3) || st[st.length - 1].k !== 1) continue;
      const lim = icu && st[st.length - 1].stable ? 360 : 180, g = l[i + 1].at - l[i].at;
      if (g > lim + 15 && g < 1440 * 4) gaps.push({ a: l[i].r, b: l[i + 1].r, g, lim, st: st[st.length - 1] });
    }
    if (!gaps.length) return;
    const h = g => { const x = Math.floor(g / 60), m = g % 60; return `${x} ч${m ? ` ${m} мин` : ''}`; }, max = gaps.reduce((p, q) => q.g > p.g ? q : p);
    c.add('REC-05', { ev: [c.lab(c.around(max.st.s, max.st.e), 'тяжёлое состояние'), c.lab(c.head(max.a), 'запись'), c.lab(c.head(max.b), 'следующая запись'), ...gaps.filter(x => x !== max).slice(0, 4).map(x => c.lab(c.head(x.a), 'после этой записи тоже перерыв ' + h(x.g)))],
      msg: `При тяжёлом состоянии между записями ${c.recName(max.a).replace(/^\D+/, '')} и ${c.recName(max.b).replace(/^\D+/, '')} — ${h(max.g)}. ${gaps.length > 1 ? `Всего таких перерывов: ${gaps.length}. ` : ''}Норма — каждые ${max.lim / 60} ч.` });
  });

  reg('REC-06', c => {
    const a = c.F.adm, d = c.F.dis; if (!a || c.dayHospital) return;
    const seen = new Set();
    for (const r of c.R) if (r.day && r.type !== 'epi' && c.affirmed(HEAD_RE, r.start, r.end)) seen.add(r.day);
    for (const x of c.find(HEAD_RE)) { const s = c.M.lineStart(x.s), e = c.M.lineEnd(x.e); for (const q of c.M.datesIn(s, e)) if (q.day && /осмотр|обход|қара/iu.test(c.text.slice(s, e))) seen.add(q.day); }
    const miss = [], ev = [];
    if (c.isWorkday(a.day) && !seen.has(a.day)) {
      const late = a.time && a.time.min >= 960; let nx = a.day + 1; while (!c.isWorkday(nx)) nx++;
      if (!(late && seen.has(nx))) { miss.push(`в день поступления ${c.T.fmtDay(a.day)}`); ev.push(c.around(a.start, a.end)); }
    }
    // Детям осмотр заведующего нужен в первые сутки и в выходной день
    if (c.child && !c.isWorkday(a.day) && ![...seen].some(q => q === a.day || q === a.day + 1) && lastDay(c) > a.day) { miss.push(`в первые сутки после поступления ${c.T.fmtDay(a.day)} (ребёнок)`); ev.push(c.around(a.start, a.end)); }
    if (d && !c.lethal && d.day > a.day) {
      const epi = c.recs('epi').some(r => c.has && c.affirmed(HEAD_RE, r.start, r.end)); let from = d.day - 1; while (!c.isWorkday(from) && from > a.day) from--;
      let ok = epi; for (let q = from; q <= d.day; q++) if (seen.has(q)) ok = true;
      if (!ok) { miss.push(`перед выпиской ${c.T.fmtDay(d.day)}`); ev.push(c.around(d.start, d.end)); }
    }
    if (miss.length) c.add('REC-06', { ev, msg: `Не найден осмотр заведующего отделением ${miss.join(' и ')}.` });
  });

  const CONSENT = '(?:ознакомлен\\p{L}*\\s+и\\s+)согласен|согласна(?=[^.\\n]{0,40}подпис)|вкладн\\p{L}*\\s+лист\\p{L}*\\s+3(?!\\d)(?=[^.\\n]{0,60}подписан)|согласи[еяюи]\\p{L}*|келісім\\p{L}*|(?<!\\p{L})(?:И\\.?Д?\\.?С|ДИС)(?=\\s*(?:[:–—-]|на\\s|подпис|получ|от\\s|есть|имеется))';
  reg('REC-07', c => {
    const l = c.find(CONSENT).filter(x => !/обработк\p{L}*\s+(?:перс|данн)/iu.test(c.text.slice(x.s, x.e + 40)));
    const bad = [], good = [], refused = [];
    for (const x of l) {
      const [s, e] = c.T.clauseBounds(c.text, x.s, x.e), q = c.text.slice(s, Math.min(c.text.length, e + 60)).split('\n')[0];
      if (/_{3,}|\[\s*указать/iu.test(q) && !/(?:получен|подписан|оформлен)\p{L}*/iu.test(q)) continue;
      const neg = /(?:согласи\p{L}*[^.;\n]{0,70}(?:не\s+(?:было\s+)?(?:получ|подпис|оформ|взят|прилож|представ|найден)|отсутств)|(?:нет|без|отсутств\p{L}*)\s+(?:\p{L}+\s+){0,3}(?:согласи|подпис)|подпис\p{L}*[^.;\n]{0,40}(?:отсутств|нет)|келісім\p{L}*[^.;\n]{0,60}(?:алынба|жоқ|қол\s+қойылма|рәсімделме))/iu.test(q);
      if (neg && /отказ/iu.test(c.text.slice(s, Math.min(c.M.lineEnd(e), e + 80)))) { refused.push(x); continue; } // отказ от отдельного вмешательства оформлен
      (neg ? bad : good).push(x);
    }
    const exempt = c.has('(?:без\\s+согласия|согласие)[^.\\n]{0,120}(?:консилиум|ст\\.?\\s*137|жизненн\\p{L}*\\s+показани)|(?:консилиум|ст\\.?\\s*137|жизненн\\p{L}*\\s+показани)[^.\\n]{0,120}(?:без\\s+(?:\\p{L}+\\s+){0,2}согласия)');
    if (exempt) return;
    if (bad.length) c.add('REC-07', { cls: 'confirmed', explicit: true, ev: bad.slice(0, 3).map(x => c.around(x.s, x.e)), title: 'Информированное согласие не получено', msg: 'В карте прямо записано, что согласие не получено или не подписано.' });
    else if (!good.length && !refused.length) c.add('REC-07', { ev: [l[0] ? c.around(l[0].s, l[0].e) : c.anchor()], msg: 'В тексте нет сведений об информированном согласии пациента или законного представителя.' });
  });

  /** Текст эпикриза вместе с его подразделами. */
  function epiRange(c) { const i = c.R.findIndex(r => r.type === 'epi'); if (i < 0) return null; let j = i;
    // Подпись врача в конце завершает эпикриз; то, что стоит после неё, к нему не относится
    const signedOff = r => /(?:врач|дәрігер|зав\p{L}*|меңгеруші)[^\n]{0,40}?\p{Lu}\p{Ll}+[^\n]*\s*$/iu.test(c.text.slice(Math.max(r.start, r.end - 260), r.end));
    while (j + 1 < c.R.length && !signedOff(c.R[j]) && ['epi', 'labs', 'recom', 'orders', 'consult', 'passport', 'newborn', 'mother'].includes(c.R[j + 1].type)) j++; return [c.R[i].start, c.R[j].end, c.R[i]]; }
  E.epiRange = epiRange;
  reg('REC-08', c => {
    const d = c.F.dis; if (!d || c.lethal) return;
    const r = epiRange(c);
    if (!r && epiTitle(c)) return;
    if (!r) { c.add('REC-08', { ev: [c.around(d.start, d.end)], title: 'Нет выписного эпикриза', msg: `Пациент выписан ${c.T.fmtDay(d.day)}, выписной эпикриз в тексте не найден.` }); return; }
    const t = c.text.slice(r[0], r[1]), miss = [];
    const chk = (name, re) => { if (!re.test(t)) miss.push(name); };
    chk('диагноз', /диагноз|д-з|Ds\b/iu); const drug = E.drugs && E.drugs(c).some(h => h.s >= r[0] && h.s < r[1] && !h.advice && !h.neg);
    if (!drug) chk('проведённое лечение', /лечен|терапи|получал|операци|провед[её]н|трансфуз|инфузи|гемостаз|фототерап|(?<!\p{L})ем(?:і|деу|дел)?(?!\p{L})|тағайындал/iu);
    chk('результаты исследований', /анализ|ОАК|БАК|ОАМ|СРБ|КЩС|КОС|лейкоц|билируб|креатин|посев|тропонин|Rg|Эхо|(?<!\p{L})б\/х|обследован|УЗИ|НСГ|ЭКГ|КТ|рентген|R-гр|лаборатор|зертхан|талдау|гемоглобин|(?<!\p{L})Hb|ЖҚА|→|->|SpO|pO2|ОФВ|глюкоз|гликеми|(?<!\p{L})кали[йя]|натри[йя]|МНО|(?<!\p{L})pH|цитоз|\d\s*[–—]\s*\d+[.,]\d/iu);
    chk('динамика или состояние при выписке', /состояни|жағдай|динамик|исход|нәтиже|улучш|выздоров|удовл|снизил|уменьшил|купиров|нормализ|регресс|жақсар|төменде|қалыпты/iu); chk('рекомендации', /рекоменд|(?<!\p{L})рек\.|ұсын|наблюдени\p{L}*\s+(?:у\s+)?(?:педиатр|участков|терапевт|невролог|гинеколог|хирург)|явка|диспансерн|кеңес\s+бер/iu);
    if (miss.length) c.add('REC-08', { ev: [c.head(r[2])], title: 'Выписной эпикриз неполный', msg: `В эпикризе не найдено: ${miss.join(', ')}.`, fix: `Дополнить эпикриз по данным карты: ${miss.map(x => `${x} — [указать]`).join('; ')}.` });
  });

  /** Всё, что относится к поступлению: паспортная часть, первичный осмотр, записи дня поступления до первых дневников. */
  function admText(c) {
    const a = c.F.adm; let s = '';
    for (const r of c.R) if (['passport', 'adm', 'mother', 'newborn'].includes(r.type) || (a && r.day === a.day && ['diary', 'head', 'consult'].includes(r.type)) || (r.type === 'labs' && c.R.indexOf(r) < c.R.findIndex(x => x.type === 'diary'))) s += '\n' + r.text;
    return s;
  }
  const firstExam = c => c.recs('adm')[0] || (c.F.adm ? c.R.find(r => r.day === c.F.adm.day && ['diary', 'head', 'newborn'].includes(r.type)) : null);
  reg('REC-09', c => {
    const r = firstExam(c); if (!r) return; const t = admText(c), miss = [];
    if (c.newborn) {
      if (!/беременн|мат(?:ь|ери)|анамнез|роды|родил|жүктілік|ана(?:сы|мнез)/iu.test(t)) miss.push('анамнез матери, течение беременности и родов');
    } else {
      if (!/жал(?:об|у)|ж-бы|(?<!\p{L})жал\.|шағым|без\s+сознания|(?<!\p{L})кома(?!\p{L})|сопор|седац|контакту?\s+не\s*доступ|ес-?түссіз/iu.test(t)) miss.push('жалобы');
      if (!/ан(?:амнез\p{L}*|\.)\s+(?:болезни|заболев|настоящ|morbi)|истори\p{L}*\s+(?:настоящего\s+)?заболевания|больн(?:а|ой)\s+\d|an(?:amnesis|\.)?\s*morbi|из\s+анамнеза|болен|больн(?:а|ой)\s+(?:с|в\s+течение)|заболел|считает\s+себя|ауру\p{L}*\s+(?:тарихы|анамнез)|ауырғанына|ан\.?\s*заб|анамнез\p{L}*\s*[:.–-]|в\s+течение\s+\d|дней\s+назад|накануне|с\s+утра/iu.test(t)) miss.push('анамнез заболевания');
      if (!/ан(?:амнез\p{L}*|\.)\s+(?:жизни|vitae)|an(?:amnesis|\.)?\s*vitae|ан\.?\s*жизни|истори\p{L}*\s+жизни|перенес[её]н|наследственн|вредн\p{L}*\s+привыч|рос(?:ла)?\s+и\s+разв|өмір|хронич\p{L}*\s+заболев|туберкул|акушерск\p{L}*\s+анамнез|беременность\s+\d|паритет/iu.test(t)) miss.push('анамнез жизни');
    }
    if (!/объектив|praesens|состояни|жағдай|(?<!\p{L})ЧСС|(?<!\p{L})АД(?!\p{L})/iu.test(t)) miss.push('объективный статус');
    if (miss.length) c.add('REC-09', { ev: [c.head(r)], msg: `В осмотре при поступлении не найдено: ${miss.join(', ')}.`, fix: `Дополнить осмотр: ${miss.map(x => x + ' — [указать]').join('; ')}.` });
  });
  reg('REC-10', c => { const r = firstExam(c); if (!r || c.newborn || c.has('аллерг(?!олог(?!ическ))\\p{L}*|непереносимост\\p{L}*')) return; c.add('REC-10', { ev: [c.head(r)], msg: 'В осмотре при поступлении нет сведений об аллергии и непереносимости препаратов.' }); });
  reg('REC-11', c => {
    const r = firstExam(c); if (!r) return; const miss = [], both = c.has('план\\p{L}*\\s+(?:ведения|обследования\\s+и\\s+лечения|лечебно-диагностич\\p{L}*)|тексеру\\s+(?:және|мен)\\s+ем\\p{L}*\\s+жоспар\\p{L}*');
    if (!both && !c.has('пл(?:ан\\p{L}*|\\.)\\s+(?:до)?обсл\\p{L}*|план\\p{L}*\\s+диагност\\p{L}*|обследование\\s*:|обсл\\p{L}{0,3}\\.\\s*:|обследовать|(?:назначен\\p{L}*|рекомендован\\p{L}*|показан\\p{L}*|запланирован\\p{L}*)\\s+(?:до)?обследовани\\p{L}*|тексеру\\s+жоспар\\p{L}*|зерттеу\\s+жоспар\\p{L}*|план\\s*:') && !c.R.some(q => q.fields.some(f => ['planExam', 'planBoth'].includes(f.name)))) miss.push('план обследования');
    if (!both && !c.has('пл(?:ан\\p{L}*|\\.)\\s+(?:леч|терапи)\\p{L}*|тактика\\s+лечения|лист\\p{L}*\\s+(?:врачебн\\p{L}*\\s+)?назначени\\p{L}*|назначени\\p{L}*|назначен\\p{L}*|лечение\\s*:|леч\\.\\s*:|лечить|ем\\p{L}*\\s+жоспар\\p{L}*|тағайында\\p{L}*|план\\s*:') && !c.R.some(q => q.fields.some(f => ['planTreat', 'planBoth'].includes(f.name)))) miss.push('план лечения');
    if (miss.length) c.add('REC-11', { ev: [c.head(r)], msg: `Не найден ${miss.join(' и ')}.`, fix: `Дополнить осмотр: ${miss.map(x => x + ' — [указать]').join('; ')}.` });
  });
  reg('REC-12', c => {
    const l = c.recs('diary').filter(r => r.date && !r.time && r.text.length > r.headEnd - r.start + 8); if (!l.length) return;
    c.add('REC-12', { ev: l.slice(0, 5).map(r => c.head(r, 90)), msg: `Без времени осмотра: ${l.length} из ${c.recs('diary').filter(r => r.date).length} дневниковых записей.` });
  });
  const NAME = '\\p{Lu}{3,}\\s+\\p{Lu}\\.\\s?(?:\\p{Lu}\\.)?|\\p{Lu}[\\p{Ll}-]+\\s+\\p{Lu}\\.\\s?(?:\\p{Lu}\\.)?|\\p{Lu}\\.\\s?(?:\\p{Lu}\\.\\s?)?\\p{Lu}\\p{Ll}{2,}';
  const SIGN = new RegExp(`(?:[Вв]рач|[Дд]әрігер|[Зз]ав)[^\\n:]{0,40}[:\\s–—-]\\s*\\p{Lu}{3,}\\s+\\p{Lu}{3,}|(?:врач|дәрігер|леч|деж|зав|неонатолог|реаниматолог|хирург|педиатр|терапевт|гинеколог|кардиолог|подпис|қолы|ФИО|меңгеруші)[^\\n:]{0,40}[:\\s–—-]\\s*(?:${NAME}|\\[[^\\]\\n]+\\]|ID\\s*[№:]?\\s*\\d|\\p{Lu}[\\p{Ll}]{2,}(?=\\s*(?:$|\\n|[,;.]))|подпись)|(?:${NAME})|подпись\\s+\\p{L}|\\[(?:ФИО|ВРАЧ|врач)[^\\]\\n]*\\]|ID\\s*[№:]?\\s*\\d{2,}`, 'u');
  const signed = (c, r) => { const t = c.text.slice(r.start, r.end); return SIGN.test(t) || /(?:[Вв]рач|[Дд]әрігер|[Пп]одпись|[Ққ]олы|[Зз]ав|[Хх]ирург)\p{L}*[^\n]{0,20}[:–—-]\s*\p{Lu}\p{Ll}+/u.test(t); };
  reg('REC-13', c => {
    const l = c.recs('diary', 'adm', 'head', 'just', 'epi', 'cons').filter(r => r.text.length > 60); if (!l.length) return;
    // Подпись может стоять один раз под несколькими записями одного дня.
    const bad = l.filter(r => !signed(c, r) && !(r.type === 'cons' && /(?:в\s+составе|участник|құрам)/iu.test(r.text)) && !l.some(q => q.day && q.day === r.day && q.start > r.start && signed(c, q) && q.type === r.type)); if (!bad.length) return;
    c.add('REC-13', { ev: bad.slice(0, 5).map(r => c.head(r, 100)), msg: `Врач не указан в ${bad.length} из ${l.length} записей.`, severity: bad.length === l.length || bad.length > 2 ? 'medium' : 'low' });
  });
  reg('REC-14', c => {
    const pat = (/(?:[Фф]\.?\s?[Ии]\.?\s?[Оо]\.?|[Пп]ациент\p{L}*|[Бб]ольн(?:ой|ая)|[Нн]ауқас\p{L}*|[Аа]ты-жөні)[^\n:]{0,20}[:\s]\s*(\p{Lu}\p{Ll}+)/u.exec(c.text) || [])[1];
    for (const r of c.recs('cons')) {
      const t = c.text.slice(r.start, r.end), first = /(?:в\s+составе|состав\p{L}*|участник\p{L}*|участвовал\p{L}*|присутств\p{L}*|құрам\p{L}*|қатысқан\p{L}*)[\s:–—-]*/iu.exec(t);
      const names = new Set(); for (const m of c.T.all(new RegExp(NAME, 'gu'), t)) { const n = m[0].trim().toLowerCase().replace(/\s+/g, ' '); if (!(pat && n.includes(pat.toLowerCase().slice(0, 5)))) names.add(n); }
      let roles = 0, s = r.start, e = r.start;
      if (first) {
        const part = t.slice(first.index + first[0].length).split(/(?:\n\s*\n|\.\s+(?=\p{Lu}\p{Ll}{3,})|(?:[Жж]алоб|[Сс]остояни|[Дд]иагноз|[Зз]аключени|[Рр]ешени|[Аа]намнез|[Пп]роведен|[Оо]смотрен|[Шш]ешім)\p{L}*)/u)[0];
        roles = part.split(/[,;\n]|\s+и\s+|\s+және\s+/iu).filter(x => /(?:врач|зав|главн|неонатолог|реаниматолог|хирург|кардиолог|невролог|анестезиолог|терапевт|акушер|гинеколог|педиатр|профессор|доцент|нефролог|гематолог|трансфузиолог|дәрігер|меңгеруші|инфекционист|окулист|офтальмолог|онколог|пульмонолог|эндокринолог|уролог)/iu.test(x)).length;
        roles = Math.max(roles, part.split(/[,;\n]|\s+и\s+/u).filter(x => /^\s*\p{Lu}[\p{Ll}-]{2,}\s+\p{Lu}[\p{Ll}-]{2,}(?:\s+\p{Lu}\p{Ll}+)?\s*\.?\s*$/u.test(x)).length);
        s = r.start + first.index; e = Math.min(r.end, s + first[0].length + part.trimEnd().length);
      }
      const num = /(?:в\s+составе\s+)?(\d+|тр[её]х|четыр[её]х|пяти|двух)\s+(?:врач|специалист)/iu.exec(t), said = num ? { двух: 2, трех: 3, трёх: 3, четырех: 4, четырёх: 4, пяти: 5 }[num[1].toLowerCase()] || +num[1] : 0;
      const n = Math.max(names.size, roles, said || 0);
      if (n >= 3) continue;
      if (n === 0) c.add('REC-14', { cls: 'missing', severity: 'medium', ev: [c.head(r)], title: 'Не указан состав консилиума', msg: 'В записи консилиума не перечислены участники.' });
      else c.add('REC-14', { ev: [c.head(r), first && c.ev(s, Math.min(e, s + 200), 'участники')], msg: `В записи консилиума указано участников: ${n}. Нужно не менее трёх врачей.` });
    }
  });
  const OBJ = /(?:ЧСС|ЧДД|(?<!\p{L})АД(?!\p{L})|пульс|PS|температур|(?<!\p{L})[tT]\s*[°º:–=-]?\s*(?:тела\s*)?\d|SpO|сатурац|живот|дыхани|хрип|тон\p{L}*\s+серд|кож|диурез|мочеисп|стул|масс\p{L}*|(?<!\p{L})вес(?!\p{L})|аускульт|лимфоуз|язык|зев|рефлекс|тонус|рана|повязк|лохи|матк|молочн|сознани|°|жүрек|тыныс|(?<!\p{L})іш|қан\s+қысым|тері|дене\s+қызуы|жөтел|кашель|отёк|отек|перистальт|менинг|родничок|сердцебиени|открыти\p{L}*\s+(?:\d|полн)|схватк|потуг|воды\s|(?<!\p{L})плод\p{L}*|FiO|PEEP|ИВЛ|ТШЖ|ЖСЖ|ТАЖ|АҚ)/iu;
  reg('REC-15', c => {
    const l = c.recs('diary').filter(r => r.day && r.text.length > r.headEnd - r.start + 5 && !/(?:обоснован|эпикриз|консилиум|о\s+смерти|родил(?:ся|ась)|(?<!\p{L})роды|босану|туды|негізде|остановк\p{L}*\s+(?:кровообр|сердц)|асистоли|СЛР|реанимационн|(?<!\p{L})(?:ЭГДС|ФГДС|ФГС|УЗИ|КТ|МРТ|рентген|бронхоскоп|колоноскоп)\p{L}*\s*(?:$|\n|[.:|]))/imu.test(c.text.slice(r.start, r.start + 160)) && !OBJ.test(c.text.slice(r.headEnd, r.end))); if (!l.length) return;
    c.add('REC-15', { ev: l.slice(0, 5).map(r => c.ev(r.start, Math.min(r.end, r.start + 200))), msg: `Нет ни одного показателя осмотра в записях: ${l.slice(0, 5).map(r => c.recName(r).replace(/^\D+/, '')).join(', ')}${l.length > 5 ? ` и ещё ${l.length - 5}` : ''}.`, severity: l.length > 2 ? 'medium' : 'low' });
  });

  reg('REC-16', c => {
    if (c.lethal) return; const x = c.affirmed('выпис\\p{L}*[^.\\n]{0,60}по\\s+(?:собственному|личному|своему)\\s+желанию|по\\s+(?:собственному|личному)\\s+желанию[^.\\n]{0,40}выпис\\p{L}*|самовольно\\s+(?:покинул|уш[её]л|ушла|оставил)\\p{L}*|өз\\s+еркімен\\s+(?:шық|кет)\\p{L}*'); if (!x) return;
    if (c.has('отказ\\p{L}*|расписк\\p{L}*|(?:последстви|риск|осложнени)\\p{L}*[^.\\n]{0,40}(?:разъяс|предупр|ознаком)\\p{L}*|(?:предупрежд|разъясн)\\p{L}*|бас\\s+тарт\\p{L}*|қолхат')) return;
    c.add('REC-16', { ev: [c.around(x.s, x.e)], msg: 'Пациент выписан по собственному желанию или ушёл самовольно. Письменный отказ с разъяснением последствий в тексте не найден.' });
  });

  // ── Переливание ──────────────────────────────────────────────────────────────
  const trAnchor = c => c.transfusion.rec ? c.head(c.transfusion.rec) : c.around(c.transfusion.at.s, c.transfusion.at.e);
  reg('TRN-01', c => { if (!c.transfusion) return;
    const T0 = '(?:перелив|трансфуз|гемотранс|компонент\\p{L}*\\s+крови|құю)'; const l = c.find(CONSENT).filter(x => { const q = c.text.slice(Math.max(c.M.lineStart(x.s), x.s - 120), Math.min(c.M.lineEnd(x.e), x.e + 160)); return new RegExp(T0, 'iu').test(q) && !c.T.negated(c.text, x.s, x.e) && !/не\s+(?:получ|подпис|оформ)/iu.test(c.text.slice(...c.T.clauseBounds(c.text, x.s, x.e))); });
    if (!l.length && !c.has('консилиум[^.\\n]{0,200}(?:перелив|трансфуз)\\p{L}*[^.\\n]{0,120}(?:без\\s+согласи|жизненн)')) c.add('TRN-01', { ev: [trAnchor(c)], msg: 'Переливание проведено, согласие именно на переливание в тексте не найдено.' }); });
  reg('TRN-02', c => { if (!c.transfusion || c.recs('pretransf').length || c.affirmed('пред-?трансфузионн\\p{L}*\\s+(?:эпикриз|осмотр)\\p{L}*|показани\\p{L}*\\s+(?:к|для)\\s+(?:гемо)?(?:трансфузи|переливани)\\p{L}*|обосновани\\p{L}*\\s+(?:гемо)?(?:трансфузи|переливани)\\p{L}*|құю\\s+алдындағы')) return; c.add('TRN-02', { ev: [trAnchor(c)], msg: 'Переливание проведено, предтрансфузионный эпикриз в тексте не найден.' }); });
  reg('TRN-03', c => { if (!c.transfusion || c.affirmed('биологическ\\p{L}*\\s+проб\\p{L}*|биопроб\\p{L}*|проб\\p{L}*\\s+(?:на\\s+)?биологическ\\p{L}*|биологиялық\\s+сын\\p{L}*') || c.find('биологическ\\p{L}*\\s+проб\\p{L}*|биопроб\\p{L}*').some(x => /отриц|теріс/iu.test(c.text.slice(x.e, x.e + 40)))) return; const neg = c.find('биологическ\\p{L}*\\s+проб\\p{L}*|биопроб\\p{L}*')[0]; c.add('TRN-03', { ev: [trAnchor(c), neg && c.around(neg.s, neg.e)], msg: 'В протоколе переливания нет результата биологической пробы.' }); });
  reg('TRN-04', c => { if (!c.transfusion) return;
    const hours = new Set(); for (const x of c.find('(?:через|после|спустя|кейін)?\\s*(\\d|один|два|три|бір|екі|үш)(?:\\s*-?\\s*(?:й|ый|ой))?\\s*(?:ч(?:ас\\p{L}*)?|сағ\\p{L}*)(?!\\p{L})(?:\\s+(?:после|кейін))?')) { const near = c.text.slice(Math.max(0, x.s - 140), x.e + 80); if (/(?:трансфуз|перелив|через|после|құю|кейін)/iu.test(near)) hours.add(x.m[1]); }
    if (hours.size >= 2 || c.has('через\\s+1\\s*[,;]\\s*2|(?:трижды|(?<!проб[^.\\n]{0,40})тр[её]хкратн\\p{L}*(?!\\s+(?:проб|введ|биол))|ежечасн\\p{L}*|кажд\\p{L}*\\s+час)|лист\\p{L}*\\s+наблюдени\\p{L}*\\s+(?:за\\s+)?(?:реципиент|после)|1\\s*-?\\s*2\\s*-?\\s*3\\s*ч')) return;
    c.add('TRN-04', { ev: [trAnchor(c)], msg: 'После переливания не найдены трёхкратные измерения температуры, АД и пульса с интервалом 1 час.' }); });

  // ── Операция ─────────────────────────────────────────────────────────────────
  reg('SUR-01', c => { if (!c.operation || c.operation.rec) return; c.add('SUR-01', { ev: [c.around(c.operation.at.s, c.operation.at.e)], msg: 'Операция упомянута как выполненная, протокол операции в тексте не найден.' }); });
  reg('SUR-02', c => { for (const r of c.recs('op')) {
    const t = r.text, miss = [], times = c.M.timesIn(r.start, r.end).length;
    if (times < 2 && !/(?:начал|басталу|начато)\p{L}*[^\d\n]{0,25}\d{1,2}\s*[:.ч-]\s*\d{2}[^\n]*?(?:оконч|конец|законч|аяқтал|–|—|-|\/)[^\d\n]{0,25}\d{1,2}\s*[:.ч-]\s*\d{2}/iu.test(t) && !/(?:длительност|продолжительност|ұзақтығы)\p{L}*[^\n]{0,30}\d/iu.test(t)) miss.push('время начала и окончания');
    if (!/кровопотер|крови\s+потеря|қан\s+(?:жоғалту|кету)/iu.test(t)) miss.push('кровопотеря');
    if (!/бригад|ассистент|хирург|оператор|операционн\p{L}*\s+(?:сестр|м\/с)|ота\s+жасаған/iu.test(t)) miss.push('состав бригады');
    if (miss.length) c.add('SUR-02', { ev: [c.head(r)], msg: `В протоколе операции не найдено: ${miss.join(', ')}.`, fix: `Дополнить протокол: ${miss.map(x => x + ' — [указать]').join('; ')}.` });
  } });
  reg('SUR-03', c => { if (!c.operation) return;
    const an = c.affirmed('наркоз\\p{L}*|эндотрахеальн\\p{L}*|ЭТН|ТВА|спинальн\\p{L}*|спинномозгов\\p{L}*|эпидуральн\\p{L}*|перидуральн\\p{L}*|регионарн\\p{L}*|общ\\p{L}*\\s+анест\\p{L}*|СМА(?=\\s|\\.|,)|комбинированн\\p{L}*\\s+анест\\p{L}*|жалпы\\s+анестезия|жұлын\\p{L}*\\s+анестези\\p{L}*'); if (!an) return;
    if (c.recs('anesth').length || c.has('(?:осмотр\\p{L}*|осмотрен\\p{L}*|консультаци\\p{L}*|заключени\\p{L}*)[^.\\n]{0,40}анестезиолог\\p{L}*|анестезиолог\\p{L}*[^.\\n]{0,60}(?:осмотр|ASA|риск|согласован|қара)\\p{L}*|(?:риск\\p{L}*\\s+(?:по\\s+)?)?ASA|премедикаци\\p{L}*[^.\\n]{0,60}анестезиолог')) return;
    c.add('SUR-03', { ev: [c.around(an.s, an.e)], msg: 'Операция под анестезией, осмотр анестезиолога до операции в тексте не найден.' }); });

  reg('SUR-04', c => {
    if (!c.operation) return; const l = c.find(CONSENT).filter(x => !c.T.negated(c.text, x.s, x.e)); if (!l.length) return; // вовсе нет согласия — об этом REC-07
    const line = x => c.text.slice(c.M.lineStart(x.s), Math.min(c.M.lineEnd(x.e), x.e + 200));
    if (l.some(x => /(?:операц|оператив|хирург|вмешател|инвазив|анестез|наркоз|кесарев|эктоми|лапаро|ота(?!\p{L})|процедур|манипуляц|лечени|медицинск\p{L}*\s+помощ|вкладн|ознакомлен|ем(?:ге|деу)|араласу)/iu.test(line(x))) || l.some(x => !/(?:госпитализ|стационар|обработк|данны|перелив|трансфуз|обследован|жатқыз|деректер|құю)/iu.test(line(x)))) return;
    if (c.has('(?:консилиум|жизненн\\p{L}*\\s+показани)[^.\\n]{0,120}(?:операц|вмешат)')) return;
    c.add('SUR-04', { ev: [c.operation.rec ? c.head(c.operation.rec) : c.around(c.operation.at.s, c.operation.at.e), c.around(l[0].s, l[0].e)], msg: 'Операция выполнена, а найденное согласие её не упоминает.' });
  });

  // ── Новорождённый, роды, смерть ──────────────────────────────────────────────
  reg('NEO-01', c => { if (!c.newborn || c.has('апгар\\p{L}*|apgar') || c.has('роды\\s+(?:на\\s+дому|вне|домашн)\\p{L}*|домашние\\s+роды')) return; const r = firstExam(c) || c.R[0]; c.add('NEO-01', { ev: [r ? c.head(r) : c.anchor()], msg: 'В карте новорождённого нет оценки по шкале Апгар.' }); });
  reg('NEO-02', c => { if (!c.newborn || c.lethal || !c.F.dis || !c.F.born || c.F.dis.day - c.F.born.day <= 3) return;
    if (c.has('(?:неонатальн\\p{L}*\\s+|наследственн\\p{L}*[^.\\n]{0,40})скрининг\\p{L}*|скрининг\\p{L}*(?!\\s*(?:слух|ауди|НСГ|УЗ|сердц|пульсокс|ВПС))|ФКУ|фенилкетонури\\p{L}*|врожд[её]нн\\p{L}*\\s+гипотиреоз\\p{L}*|пят\\p{L}*\\s+(?:тест|кров)|сухо\\p{L}*\\s+пятн\\p{L}*')) return;
    c.add('NEO-02', { ev: [c.around(c.F.dis.start, c.F.dis.end)], msg: 'Нет даты скрининга на наследственную патологию или причины, почему он отложен.' }); });
  reg('OBS-01', c => { if (!c.motherChart || c.has('партограмм\\p{L}*') || c.has('(?:роды|родил\\p{L}*)[^.\\n]{0,40}(?:вне\\s+(?:стационар|медицинск|леч)|на\\s+дому|дома(?!\\p{L})|в\\s+(?:машине|автомобил|скорой|пути|при[её]мн))|домашн\\p{L}*\\s+роды|(?:планов|операци)\\p{L}*[^.\\n]{0,30}кесарев\\p{L}*\\s+сечени')) return;
    const lb = c.affirmed('(?:период|биомеханизм)\\s+родов|раскрыти\\p{L}*\\s+(?:шейки\\s+матки|маточного\\s+зева)|потуг\\p{L}*|(?:срочн|преждевременн|самопроизвольн|физиологическ)\\p{L}*\\s+роды|роды\\s+(?:через\\s+естественн|самопроизв|срочн|в\\s+головном)\\p{L}*|(?:родил\\p{L}*|родоразрешен\\p{L}*)\\s+(?:через\\s+)?(?:естественн\\p{L}*|самостоятельно)|босану'); if (!lb) return;
    c.add('OBS-01', { ev: [c.around(lb.s, lb.e)], msg: 'Роды через естественные родовые пути, партограмма в тексте не найдена.' }); });
  reg('KIL-03', c => { if (!c.lethal || c.recs('deathEpi').length || c.affirmed('посмертн\\p{L}*\\s+эпикриз\\p{L}*|өлім\\p{L}*\\s+(?:\\p{L}+\\s+)?эпикриз\\p{L}*')) return;
    if (c.recs('epi').some(r => /смерт|умер|летальн|скончал|қайтыс|өлім/iu.test(r.text))) return;
    const d = c.F.dea || c.F.deaTime; c.add('KIL-03', { ev: [d ? c.around(d.start, d.end) : c.anchor()], msg: 'Зафиксирован летальный исход, посмертный эпикриз в тексте не найден.' }); });
}));
