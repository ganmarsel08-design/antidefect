/* Антидефект — правила: даты и время (CHR), хронология летального исхода (KIL-01, KIL-02). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./engine.js'));
  else factory(root.DefectEngine);
}(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const reg = E.register, hm = E.hm;
  const STAY = ['diary', 'adm', 'head', 'just', 'cons', 'stageEpi', 'pretransf', 'transf', 'op', 'resus', 'consult'];

  reg('CHR-01', c => {
    const ev = [];
    for (const d of c.M.dates) if (!d.valid) ev.push(c.around(d.start, d.end, 120));
    for (const t of c.M.times) if (!t.valid) {
      const before = c.text.slice(Math.max(0, t.start - 16), t.start);
      if (c.M.dates.some(d => d.end <= t.start && t.start - d.end <= 8) || /(?:(?<!\p{L})в|время|сағат|уақыты|начал\p{L}*|оконч\p{L}*|\n)\s*[:–-]?\s*$/iu.test(before)) ev.push(c.around(t.start, t.end, 120));
    }
    if (ev.length) c.add('CHR-01', { ev, msg: ev.length === 1 ? 'Такой даты или времени не существует.' : `Несуществующие даты или время: ${ev.length} места.` });
  });

  // Датированные записи пребывания, включая строки листа назначений
  const dated = c => {
    const out = c.R.filter(r => STAY.includes(r.type) && r.date && r.day).map(r => ({ day: r.day, s: r.date.start, e: r.date.end, rec: r, time: r.time }));
    for (const r of c.recs('orders')) for (const d of c.M.datesIn(r.start, r.end)) if (d.day) out.push({ day: d.day, s: d.start, e: d.end, rec: r });
    return out;
  };
  reg('CHR-02', c => {
    const b = c.F.born; if (!b) return;
    const bad = dated(c).filter(x => x.day < b.day && !c.M.isMother(x.s));
    if (c.newborn) for (const r of c.recs('labs')) for (const d of c.M.datesIn(r.start, r.end)) { const ln = c.text.slice(c.M.lineStart(d.start), c.M.lineEnd(d.end)); if (d.day && d.day < b.day && b.day - d.day < 60 && !c.M.isMother(d.start) && !/(?:мат(?:ь|ери)|беремен|плод|акушер|роды|пренат|антенат|ана(?:сы|ның))/iu.test(ln)) bad.push({ day: d.day, s: d.start, e: d.end, rec: r }); }
    if (c.F.adm && c.F.adm.day < b.day) bad.unshift({ day: c.F.adm.day, s: c.F.adm.start, e: c.F.adm.end });
    if (!bad.length || c.F.birth.filter(x => !x.mother && x.day && x.day !== b.day).length) return;
    c.add('CHR-02', { ev: [c.lab(c.around(b.start, b.end), 'дата рождения'), ...bad.slice(0, 4).map(x => c.around(x.s, x.e))], msg: `Дата рождения — ${c.T.fmtDay(b.day)}, а ${bad[0].rec && bad[0].rec.type === 'labs' ? 'анализ датирован' : 'запись датирована'} ${[...new Set(bad.map(x => c.T.fmtDay(x.day)))].join(', ')}.` });
  });
  reg('CHR-03', c => {
    const a = c.F.adm; if (!a) return;
    const min = Math.min(...c.F.admission.filter(x => !x.mother && !x.anam && x.day).map(x => x.day), a.day);
    const bad = dated(c).filter(x => (x.day < min || (x.day === min && min === a.day && a.time && x.time && x.rec.type === 'diary' && x.time.min < a.time.min - 60)) && !(c.F.born && x.day < c.F.born.day) && !/(?:до\s+(?:поступ|госпитал)|амбулатор|в\s+поликлиник|прошл|предыдущ|направ|роддом|переведен)/iu.test(c.text.slice(c.M.lineStart(x.s), c.M.lineEnd(x.e))));
    for (const g of group(bad)) c.add('CHR-03', { ev: [c.lab(c.around(g[0].s, g[0].e), 'запись'), c.lab(c.around(a.start, a.end), 'дата поступления')], msg: `${g[0].rec.type === 'orders' ? 'Назначение датировано' : 'Запись датирована'} ${c.T.fmtDay(g[0].day)}${g[0].day === a.day ? ' ' + hm(g[0].time) : ''}, а пациент поступил ${c.T.fmtDay(a.day)}${g[0].day === a.day ? ' в ' + hm(a.time) : ''}.` });
  });
  const group = l => { const m = new Map(); for (const x of l) { const k = x.rec.start + '|' + x.day; if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return [...m.values()]; };
  reg('CHR-04', c => {
    const e = c.end; if (!e || !e.day) return;
    const max = Math.max(e.day, ...c.F[e === c.F.dea ? 'death' : 'discharge'].filter(x => !x.mother && x.day).map(x => x.day));
    const bad = dated(c).filter(x => !(e === c.F.dea && ['resus', 'cons'].includes(x.rec.type)) && !/(?:контрол|явк|рекоменд|планов|посев|гистолог|вскрыт|после\s+выписки|амбулаторно)/iu.test(c.text.slice(c.M.lineStart(x.s), c.M.lineEnd(x.e)).slice(0, 160)))
      .filter(x => x.day > max || (x.day === e.day && e.time && x.time && x.rec.type === 'diary' && x.time.min > e.time.min + (e === c.F.dea ? 5 : 60)));
    // Много записей после выписки — это одна ошибочная дата, а не десятки дефектов
    if (group(bad).length > 3) { const l = group(bad); c.add('CHR-04', { ev: [c.lab(c.around(e.start, e.end), e === c.F.dea ? 'дата смерти' : 'дата выписки'), ...l.slice(0, 4).map(g => c.lab(c.around(g[0].s, g[0].e), 'запись'))], msg: `После ${e === c.F.dea ? 'смерти' : 'выписки'} (${c.T.fmtDay(e.day)}) датированы записи за ${l.length} дн.: с ${c.T.fmtDay(l[0][0].day)} по ${c.T.fmtDay(Math.max(...l.map(g => g[0].day)))}. Проверьте прежде всего саму дату ${e === c.F.dea ? 'смерти' : 'выписки'}.` }); return; }
    for (const g of group(bad)) c.add('CHR-04', { ev: [c.lab(c.around(g[0].s, g[0].e), 'запись'), c.lab(c.around(e.start, e.end), e === c.F.dea ? 'дата смерти' : 'дата выписки')], msg: `${g[0].rec.type === 'orders' ? 'Назначение датировано' : 'Запись датирована'} ${c.T.fmtDay(g[0].day)}${g[0].day === max && g[0].time ? ' ' + hm(g[0].time) : ''}, а ${e === c.F.dea ? 'смерть наступила' : 'выписка была'} ${c.T.fmtDay(e.day)}${e.time && g[0].day === e.day ? ' в ' + hm(e.time) : ''}.` });
  });
  reg('CHR-05', c => {
    const l = c.recs('diary', 'head').filter(r => r.day && r.date); if (l.length < 3) return;
    let down = 0, up = 0; for (let i = 1; i < l.length; i++) { if (l[i].day < l[i - 1].day) down++; if (l[i].day > l[i - 1].day) up++; }
    if (down > up) return; // весь блок ведётся в обратном порядке
    const lo = c.F.adm ? c.F.adm.day : -Infinity, hi = c.end && c.end.day ? c.end.day : Infinity, done = new Set();
    for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], b = l[i]; if (c.R.some(r => r.start > a.start && r.start < b.start && ['adm', 'epi', 'deathEpi', 'passport'].includes(r.type))) continue; /* другой раздел карты: порядок разделов произвольный */ if (a.type !== b.type && (a.type === 'head' || b.type === 'head')) continue;
      const back = b.day < a.day || (b.day === a.day && a.time && b.time && a.type === 'diary' && b.type === 'diary' && b.time.min < a.time.min - 1 && a.time.min < 1435);
      if (!back) continue;
      const next = l[i + 1], prev = l[i - 2];
      const bad = next && next.day >= a.day ? b : prev && b.day >= prev.day && !(next && next.day >= a.day) ? a : b;
      if (bad.day < lo || bad.day > hi || done.has(bad)) continue; done.add(bad);
      const same = a.day === b.day;
      c.add('CHR-05', { severity: same ? 'low' : 'medium', ev: [c.lab(c.head(a), 'предыдущая запись'), c.lab(c.head(b), 'следующая запись')], msg: same ? `Записи за ${c.T.fmtDay(a.day)} идут не по порядку: ${hm(a.time)}, затем ${hm(b.time)}.` : `После записи ${c.T.fmtDay(a.day)} идёт запись ${c.T.fmtDay(b.day)}.` });
    }
  });
  reg('CHR-06', c => { const { adm: a, dis: d } = c.F; if (a && d && d.day < a.day) c.add('CHR-06', { ev: [c.lab(c.around(a.start, a.end), 'поступление'), c.lab(c.around(d.start, d.end), 'выписка')], msg: `Поступление — ${c.T.fmtDay(a.day)}, выписка — ${c.T.fmtDay(d.day)}.` }); });
  reg('CHR-07', c => {
    const { adm: a } = c.F, d = c.end; if (!a || !d || !d.day || d.day < a.day) return;
    for (const x of c.find('(?<![\\d.,/-])(\\d{1,3})[ \\t]*(?:к\\/д(?!\\p{L})|койко-?\\s?дн\\p{L}*)|(?:к\\/д|койко-?\\s?дн\\p{L}*)\\s*[-–—:|]*\\s*(\\d{1,3})(?!\\d|[.,/]\\d)|төсек[\\s-]*күн\\p{L}*\\s*[-–—:|]*\\s*(\\d{1,3})(?!\\d)|(?<![\\d.,/-])(\\d{1,3})[ \\t]*төсек')) {
      const n = +(x.m[1] || x.m[2] || x.m[3] || x.m[4]), near = c.text.slice(Math.max(0, x.s - 70), x.e + 30).split('\n').pop() + '';
      const ctxLine = c.text.slice(Math.max(c.M.lineStart(x.s), x.s - 60), Math.min(c.M.lineEnd(x.e), x.e + 40));
      if (/(?:ОРИТ|ОАРИТ|реанимац|в\s+отделени|ПИТ|из\s+них|нормат|средн)/iu.test(ctxLine) || !n || !near) continue;
      const diff = d.day - a.day; if (n === diff || n === diff + 1) continue;
      c.add('CHR-07', { ev: [c.around(x.s, x.e, 160), c.lab(c.around(a.start, a.end), 'поступление'), c.lab(c.around(d.start, d.end), 'выписка')], msg: `Указано койко-дней: ${n}. По датам ${c.T.fmtDay(a.day)}–${c.T.fmtDay(d.day)} получается ${diff}${diff ? ` или ${diff + 1}` : ''}.` });
      return;
    }
  });
  reg('CHR-08', c => {
    const b = c.F.born; if (!b || c.F.birth.some(x => !x.mother && x.day && x.day !== b.day)) return;
    const seen = [];
    for (const x of c.find('(\\d{1,3})\\s*[-–]?\\s*(?:е|х|ые|й|я|ші|шы|и)?\\s*(?:сут(?:ки|ок|\\.)?|день|дня|дней|тәулік\\p{L}*|күн\\p{L}*)\\s*(?:жизни|өмір\\p{L}*)|(?:сутки|день)\\s+жизни\\s*[-–:]?\\s*(\\d{1,3})(?!\\d)|(\\d{1,3})\\s*[-–]?\\s*(?:е|и|я)?\\s*сут\\.?\\s*ж(?:\\.|(?!\\p{L}))|(\\d{1,3})\\s*(?:-?(?:е|и|я))?\\s*с\\s?[./]\\s?ж(?:\\.|(?!\\p{L}))|өмір\\p{L}*\\s+(\\d{1,3})\\s*[-–]?\\s*(?:ші|шы|інші|ыншы)?\\s*(?:тәулі[кг]|күн)\\p{L}*')) {
      const n = +(x.m[1] || x.m[2] || x.m[3] || x.m[4] || x.m[5]), r = c.M.recAt(x.s), near = c.text.slice(Math.max(c.M.lineStart(x.s), x.s - 40), x.s);
      if (!r || !r.day || !['diary', 'adm', 'head', 'cons', 'just'].includes(r.type)) continue;
      if (/(?:\d\s*[-–]\s*$|\bна\s+$|(?<!\p{L})(?:на|до|с|со|к|в|во|первы\p{L}*|в\s+первые)\s+$|ПМВ|постменстр|скорр)/iu.test(near)) continue;
      if (c.F.adm && (r.day < c.F.adm.day || (c.end && c.end.day && r.day > c.end.day))) continue;
      const diff = r.day - b.day; if (n >= diff && n <= diff + 2) continue;
      seen.push({ x, n, r, diff });
    }
    if (seen.length) c.add('CHR-08', { ev: [...seen.slice(0, 4).map(q => c.around(q.x.s, q.x.e, 160)), c.lab(c.around(b.start, b.end), 'дата рождения')], msg: `${c.T.fmtDay(seen[0].r.day)} указаны ${seen[0].n}-е сутки жизни; по дате рождения ${c.T.fmtDay(b.day)} это ${seen[0].diff + 1}-е сутки.` });
    const a = c.F.adm; if (!a || c.newborn) return;
    for (const x of c.find('(?:возраст|жасы)\\s*[:–-]?\\s*(\\d{1,3})(?!\\d)\\s*(?:лет|год\\p{L}*|жас\\p{L}*|полных)?(?!\\p{L}|\\s*(?:сут|дн|мес|нед|час|ай|күн))')) {
      if (c.M.isMother(x.s)) continue; const n = +x.m[1], q = c.T.fromDay(a.day), bb = c.T.fromDay(b.day);
      const real = q.y - bb.y - (q.m < bb.m || (q.m === bb.m && q.d < bb.d) ? 1 : 0);
      if (Math.abs(n - real) > 1) { c.add('CHR-08', { ev: [c.around(x.s, x.e, 160), c.lab(c.around(b.start, b.end), 'дата рождения')], msg: `Указан возраст ${n}, по дате рождения ${c.T.fmtDay(b.day)} на день поступления — ${real}.` }); return; }
    }
  });
  reg('CHR-09', c => {
    const kid = c.motherChart; const twins = c.has('двойн\\p{L}*|близнец\\p{L}*|тройн\\p{L}*|егіз\\p{L}*');
    for (const [k, name] of [['birth', 'рождения'], ['admission', 'поступления'], ['discharge', 'выписки']]) {
      if (k === 'birth' && twins) continue;

      let l = c.F[k].filter(x => !x.mother && x.day && !x.anam);
      if (k === 'birth' && kid && l.length > 1) l = l.filter(x => x.day < (c.F.adm ? c.F.adm.day : 1e9) - 3650); // в карте матери — рождение ребёнка
      if (k !== 'birth') l = l.filter(x => !/(?<!\p{L})(?:ОРИТ|ОАРИТ|реанимац\p{L}*|ПИТ(?!\p{L})|из\s+(?:роддом|ЦРБ|РБ|перинат)|переведен|другую|повторн|ранее|в\s+роддом)/iu.test(c.text.slice(c.M.lineStart(x.start), c.M.lineEnd(x.end)).slice(0, 220)) || /дата\s+(?:поступ|госпит|выписк)|күні/iu.test(c.text.slice(x.start, x.end)));
      const days = [...new Set(l.map(x => x.day))]; if (days.length < 2) continue;
      const ev = days.map(d => { const x = l.find(q => q.day === d); return c.around(x.start, x.end); });
      c.add('CHR-09', { ev: ev.slice(0, 4), msg: `Дата ${name} указана по-разному: ${days.map(c.T.fmtDay).join(' и ')}.` });
    }
    const ops = c.recs('op').filter(r => r.day); if (ops.length !== 1 || c.has('повторн\\p{L}*\\s+операци\\p{L}*|релапаротоми\\p{L}*')) return;
    for (const r of c.recs('epi', 'stageEpi', 'deathEpi')) for (const x of c.find('операци\\p{L}*|аппендэктоми\\p{L}*|холецистэктоми\\p{L}*|кесарев\\p{L}*\\s+сечени\\p{L}*|грыжесечени\\p{L}*|герниопластик\\p{L}*|ота(?!\\p{L})', r.start, r.end)) {
      if (/(?<!\p{L})(?:к|до|после|перед|от|для|согласие\s+на)\s+(?:\p{L}+\s+)?$/iu.test(c.text.slice(Math.max(r.start, x.s - 30), x.s))) continue;
      const line = [c.M.lineStart(x.s), c.M.lineEnd(x.e)], d = c.M.datesIn(x.e, Math.min(line[1], x.e + 50)).find(q => q.day) || c.M.datesIn(Math.max(line[0], x.s - 60), x.s).filter(q => q.day && !/[.;]\s/.test(c.text.slice(q.end, x.s))).pop();
      if (!d || d.day === ops[0].day || (c.F.adm && d.day < c.F.adm.day) || (c.F.dis && d.day === c.F.dis.day) || /(?:анамнез|ранее|сут\p{L}*\s+после|швы|снят)/iu.test(c.text.slice(Math.max(line[0], Math.min(x.s, d.start) - 30), Math.max(x.e, d.end)))) continue;
      c.add('CHR-09', { ev: [c.around(x.s, Math.max(x.e, d.end)), c.lab(c.head(ops[0]), 'протокол операции')], msg: `Дата операции указана по-разному: ${c.T.fmtDay(d.day)} и ${c.T.fmtDay(ops[0].day)}.` }); return;
    }
  });

  // ── Время процедур ───────────────────────────────────────────────────────────
  reg('CHR-10', c => {
    const span = r => { const t = c.text.slice(r.start, r.end), m = /(?:начал|начат|басталу)\p{L}*[^\d\n]{0,30}(\d{1,2})\s*[:.-]\s*(\d{2})[^\n]{0,40}?(?:оконч|конец|законч|заверш|аяқтал)\p{L}*[^\d\n]{0,30}(\d{1,2})\s*[:.-]\s*(\d{2})/iu.exec(t); return m && { a: +m[1] * 60 + +m[2], b: +m[3] * 60 + +m[4], s: r.start + m.index, e: r.start + m.index + m[0].length, h: [m[1] + ':' + m[2], m[3] + ':' + m[4]] }; };
    const at = (r, sp) => r.day === null ? null : sp ? r.day * 1440 + sp.a : r.time ? r.day * 1440 + r.time.min : null;
    for (const [type, name, max] of [['op', 'операции', 840], ['transf', 'переливания', 480]]) {
      const l = c.recs(type); for (const r of l) { const sp = span(r); if (sp && sp.b < sp.a && sp.b + 1440 - sp.a > max) c.add('CHR-10', { ev: [c.ev(sp.s, sp.e)], msg: `Начало ${name} — ${sp.h[0]}, окончание — ${sp.h[1]}: окончание раньше начала.` }); }
      if (l.length !== 1) continue; const r = l[0], t0 = at(r, span(r)); if (t0 === null) continue;
      const late = (day, time, ev, what) => { if (day !== null && time && day * 1440 + time.min > t0 + 20 && day - r.day < 3) c.add('CHR-10', { ev: [c.lab(ev, what), c.lab(c.head(r), 'протокол')], msg: `${what}: ${c.T.fmtDay(day)} ${hm(time)}, а ${type === 'op' ? 'операция начата' : 'переливание начато'} ${c.T.fmtDay(r.day)} ${hm({ h: Math.floor((t0 % 1440) / 60), mi: t0 % 60 })}.` }); };
      const pre = type === 'op' ? c.recs('preop') : c.recs('pretransf'); if (pre.length === 1) late(pre[0].day, pre[0].time, c.head(pre[0]), type === 'op' ? 'Предоперационный эпикриз' : 'Предтрансфузионный эпикриз');
      if (type === 'op') { const a = c.recs('anesth').filter(x => /осмотр/iu.test(c.text.slice(x.start, x.start + 80)) && !/после|послеопер/iu.test(c.text.slice(x.start, x.start + 120))); if (a.length === 1) late(a[0].day, a[0].time, c.head(a[0]), 'Осмотр анестезиолога'); }
      const re = type === 'op' ? /операц|анестез/iu : /перелив|трансфуз/iu, cs = c.find('согласи[еяю]\\p{L}*').map(x => { const ls = c.M.lineStart(x.s), le = c.M.lineEnd(x.e); if (!re.test(c.text.slice(ls, le)) || /отказ/iu.test(c.text.slice(ls, le))) return null; const d = c.M.datesIn(x.e, le).find(q => q.day); if (!d) return null; const tm = c.M.times.find(q => q.start >= d.end && q.start - d.end <= 12 && q.end <= le); return tm ? { d, tm, x } : null; }).filter(Boolean);
      if (cs.length === 1) late(cs[0].d.day, cs[0].tm, c.around(cs[0].x.s, cs[0].tm.end), 'Согласие');
    }
  });

  reg('KIL-01', c => {
    const l = c.F.death.filter(x => !x.mother && !x.anam && !/клиническ/iu.test(c.text.slice(Math.max(0, x.start - 15), x.end))); if (l.length < 2) return;
    const days = [...new Set(l.filter(x => x.day).map(x => x.day))], times = [...new Set(l.filter(x => x.time).map(x => x.time.min))];
    if (days.length < 2 && times.length < 2) return;
    const byTime = days.length < 2, pick = byTime ? times.map(t => l.find(x => x.time && x.time.min === t)) : days.map(d => l.find(x => x.day === d));
    c.add('KIL-01', { ev: pick.slice(0, 4).map(x => c.around(x.start, x.end)), msg: byTime ? `Время смерти указано по-разному: ${pick.map(x => hm(x.time)).join(' и ')}.` : `Дата смерти указана по-разному: ${days.map(c.T.fmtDay).join(' и ')}.` });
  });
  reg('KIL-02', c => {
    const recs = c.recs('resus'), scope = recs.length ? recs.map(r => [r.start, r.end]) : c.find('реанимационн\\p{L}*\\s+мероприяти\\p{L}*|СЛР|сердечно-?\\s?л[её]гочн\\p{L}*\\s+реанимаци\\p{L}*').slice(0, 6).map(x => [Math.max(0, x.s - 200), Math.min(c.text.length, x.e + 400)]);
    const near = (src, s, e) => { for (const x of c.find(src, s, e)) { const t = c.M.times.find(q => q.start >= x.e && q.start - x.e <= 45 && !/[\n;]|(?<!\d)\.\s/.test(c.text.slice(x.e, q.start)) && !/(?:оконч|прекращ|заверш|начат|смерт|начал)/iu.test(c.text.slice(x.e, q.start))) || c.M.times.find(q => q.end <= x.s && x.s - q.end <= 14 && /^[\s–—:-]*(?:(?:реанимац\p{L}*\s+)?(?:мероприят\p{L}*)?\s*)?$/iu.test(c.text.slice(q.end, x.s))); if (t) return { x, t }; } return null; };
    const dt = c.F.death.find(x => x.time && !x.mother);
    for (const [s, e] of scope) {
      const a = near('начат\\p{L}*|начал\\p{L}*|начало|басталды|басталуы', s, e), b = near('прекращен\\p{L}*|прекращены|окончен\\p{L}*|окончани\\p{L}*|завершен\\p{L}*|тоқтатылды|аяқталды|аяқталуы', s, e);
      const wrap = (p, q) => { let g = q - p; if (g < -720) g += 1440; return g; };
      if (a && b && wrap(a.t.min, b.t.min) < 0) return c.add('KIL-02', { ev: [c.around(a.x.s, a.t.end), c.around(b.x.s, b.t.end)], msg: `Реанимация начата в ${hm(a.t)}, а окончена в ${hm(b.t)}.` });
      if (a && dt && wrap(a.t.min, dt.time.min) < 0) return c.add('KIL-02', { ev: [c.around(a.x.s, a.t.end), c.lab(c.around(dt.start, dt.end), 'время смерти')], msg: `Реанимация начата в ${hm(a.t)}, а смерть констатирована в ${hm(dt.time)}.` });
      if (b && dt && wrap(b.t.min, dt.time.min) < -1) return c.add('KIL-02', { ev: [c.around(b.x.s, b.t.end), c.lab(c.around(dt.start, dt.end), 'время смерти')], msg: `Реанимация окончена в ${hm(b.t)}, а смерть констатирована раньше — в ${hm(dt.time)}.` });
      const m = c.find('в\\s+течение\\s+(\\d{1,3})\\s*мин\\p{L}*|(?:длительност|продолжительност)\\p{L}*[^\\d\\n]{0,40}(\\d{1,3})\\s*мин\\p{L}*|(\\d{1,3})\\s*минут\\s+(?:бойы|ішінде)', s, e)[0];
      if (a && b && m) { const n = +(m.m[1] || m.m[2] || m.m[3]), g = wrap(a.t.min, b.t.min); if (Math.abs(n - g) > 2) return c.add('KIL-02', { ev: [c.around(m.s, m.e), c.around(a.x.s, a.t.end), c.around(b.x.s, b.t.end)], msg: `Указана длительность ${n} мин, а по времени ${hm(a.t)}–${hm(b.t)} получается ${g} мин.` }); }
    }
  });
}));
