/* Антидефект — правила: дозы и назначения (DOS), анализы (LAB), незаполненные поля (FMT). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./engine.js'));
  else factory(root.DefectEngine);
}(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const reg = E.register;
  const N = '(\\d{1,3}(?:[ \\u00a0]\\d{3})+|\\d+(?:[.,]\\d+)?)', U = '(мг|мкг|г(?:р|рамм\\p{L}*)?|ЕД|МЕ|ХБ|млн\\s*ЕД|тыс\\.?\\s*ЕД|ммоль)(?!\\p{L})';
  const F = { мг: 1, мкг: 0.001, г: 1000, гр: 1000 };
  const fam = u => { u = u.toLowerCase().replace(/\s/g, ''); if (/^гр?/.test(u) && !/^г\//.test(u)) return ['мг', 1000]; if (F[u]) return ['мг', F[u]]; if (/^млн/.test(u)) return ['ед', 1e6]; if (/^тыс/.test(u)) return ['ед', 1e3]; if (u === 'ед' || u === 'ме' || u === 'хб') return ['ед', 1]; return [u, 1]; };
  const ROUTE = /(?:в\s*\/\s*в|в\s*\/\s*м|п\s*\/\s*к|в\s*\/\s*к|п\s*\/\s*о|per\s*os|p\.?\s?o\.?(?!\p{L})|внутрь|перорал|внутривенн|внутримыш|подкожн|эндотрах|интратрах|ингал|небулай|ректал|свеч|сублингв|местно|энтерал|зонд|интраназ|в\s+нос|под\s+язык|спрей|тіл\s+астына|наружно|накожно|к\s*\/\s*т|т\s*\/\s*а|б\s*\/\s*[іе]|т\s*\/\s*[іе]|ішке|бұлшықет|тамыр|тері\s+астына|капельно|микроструйно|инфузомат|титров|\bтабл|капс|эпидурал|спинал|через\s+рот|көк\s+тамыр|через\s+(?:небул|спейсер)|вагинал|интравагин|в\s+(?:оба|правый|левый|каждый)\s+(?:глаз|ух)|в\s+(?:глаз|ух)|конъюнктив|аэрозол|анестези|\d\s*(?:вдох|ингаляц)|мазь|крем|гель|пластыр|трансдерм|қынап|көзге|жергілікті|ингаляция)/iu;
  const FREQ = /(?:\d+\s*(?:раз\p{L}*|р\.?|х|x|×)\s*(?:\/|в|р|д)|[хx×]\s?\d+\s*(?:р|раз|в|\/|сут|$|[,;.\s])|кажд\p{L}*\s+\d*|однократ|разово|болюс|постоянн|непрерывн|круглосут|титр|по\s+требов|при\s+(?:бол|необход|температ|t|повыш|рвот|судорог)|1\s*раз|утром|вечер|на\s+ночь|скорост|\d\s*рет|күніне|күнделікті|сағат\s+сайын|\d-\d-\d|через\s+\d+\s*ч|q\s?\d+|\/\s*(?:сут|ч(?:ас)?(?!\p{L})|мин|день|тәул)|ежедневн|раз\s+в\s+день|в\s+\d{1,2}[:.]\d{2}|(?<!\d)\d{1,2}[:.]\d{2}(?!\d)|в\s+\d+\s+(?:приём|прием|введ)|на\s+(?:при[её]м|введение|\d+\s+час)|за\s+\d+\s*(?:мин|ч)|до\s+операции|интраоперац|стат|cito|ежечасн|қажет|асқанда|үздіксіз|бір\s+рет|таңертең|түсте|түскі|кешке|кешкі|түнге|көтерілгенде|ауырғанда|днём|в\s+обед|мл\s*\/\s*ч|дважды|трижды)/iu;
  const CANCEL = '(?:отмен[её]н\\p{L}*|отмена|отменить|отменяется|отм\\.|прекращ[её]н\\p{L}*|завершен\\p{L}*\\s+(?:курс|приём|прием|введен)\\p{L}*|тоқтатыл\\p{L}*|остановлен\\p{L}*)';

  /** Таблица через «;»: «09.09.2026; тромбоциты; 92; 150–400» читается так же, как через «|» (длина строки сохраняется). */
  const table = t => t.replace(/^[^\n]*$/gmu, l => /^\s*(?:\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{4}-\d\d-\d\d|\d{1,2}\s+\p{L}{3,9}\s+\d{4})(?:\s*(?:г|ж)(?:ода|ылы)?\.?)?\s*;[^;]*;[^;]*(?:;|$)/u.test(l) ? l.replace(/;/g, '|') : l);
  /** Все упоминания препаратов с дозой, путём, кратностью и записью, где они стоят. */
  function drugs(c) {
    if (c._drugs) return c._drugs; const { M } = c, hits = [], text = table(c.text);
    for (const d of c.D.DRUGS) for (const x of c.find('(?:' + d.re + ')(?!\\p{L})')) hits.push({ d, s: x.s, e: x.e });
    hits.sort((a, b) => a.s - b.s || b.e - a.e); const l = hits.filter((h, i) => !hits.some(q => q.d === h.d && q.e <= h.s && /^\s*\(\s*$/.test(text.slice(q.e, h.s))) && !hits.some((q, j) => j !== i && q.s <= h.s && q.e >= h.e && (q.e - q.s > h.e - h.s)));
    // «Будесонид/формотерол 160/4,5 мкг» — один комбинированный препарат: доза стоит после второго названия
    for (let i = l.length - 2; i >= 0; i--) if (/^\s*[\/+]\s*$/.test(text.slice(l[i].e, l[i + 1].s))) { l[i] = { ...l[i], e: l[i + 1].e }; l.splice(i + 1, 1); }
    for (let i = 0; i < l.length; i++) {
      const h = l[i], nl = M.lineEnd(h.e); let end = Math.min(nl, h.e + 170, i + 1 < l.length ? l[i + 1].s : Infinity);
      const seg = text.slice(h.e, end), cut = /[;]|\.\s+(?=\p{Lu}\p{Ll}{2,})|\.\s*$/u.exec(seg); if (cut) end = h.e + cut.index;
      h.end = end; h.clause = text.slice(h.e, end); h.rec = M.recAt(h.s); h.field = (M.fieldAt(h.s) || {}).name || null; h.mother = c.newborn && M.isMother(h.s);
      h.type = h.rec ? h.rec.type : null; h.day = h.rec ? h.rec.day : null;
      const pre = text.slice(M.lineStart(h.s), h.s); h.pre = pre.slice(-60);
      const cl = h.clause;
      const inDate = i => M.dates.some(q => h.e + i < q.end && h.e + i + 2 > q.start); // «с 22 июля 2026 г» — год, а не 2026 граммов
      const per = new RegExp(N + '\\s*' + U.replace('(?!\\p{L})', '') + '\\s*\\/\\s*кг(?:\\s*(?:\\/|в)\\s*(сут\\p{L}*|день|тәул\\p{L}*|раз|доз\\p{L}*|введ\\p{L}*|час|ч|мин))?', 'iu').exec(cl);
      h.perKg = per ? { v: c.T.num(per[1]), u: per[2], per: (per[3] || '').toLowerCase(), i: per.index, len: per[0].length } : null;
      h.abs = []; for (const m of c.T.all(new RegExp(N + '\\s*' + U + '(?!\\s*\\/\\s*(?:кг|мл|л(?!\\p{L})))', 'giu'), cl)) { if (inDate(m.index)) continue; const [f, k] = fam(m[2]); h.abs.push({ v: c.T.num(m[1]) * k, f, raw: m[0], i: m.index, daily: /^\s*(?:\/|в)\s*(?:сут|день|тәул)/iu.test(cl.slice(m.index + m[0].length)), rate: /^\s*\/\s*(?:ч|мин)/iu.test(cl.slice(m.index + m[0].length)) }); }
      h.vol = /\d+(?:[.,]\d+)?\s*(?:мл|капс|таб|кап(?!ель)|доз[аыу]|ампул|фл|%|мэкв|инг|вдох|пакет|саше|(?:ст|ч|дес)\.?\s*(?:л\.|лож)|ложк|капел|тамшы|мерн)|(?<!\p{L})(?:мазь|крем|гель)(?!\p{L})/iu.test(cl) || /^\p{L}*\s*(?:мазь|крем|гель)/iu.test(text.slice(h.e)) || /(?:мазь|крем|гель)/iu.test(text.slice(h.s, h.e + 12));
      h.freqN = (() => { const m = /(\d+)\s*(?:раз\p{L}*|р\.?|х|x|рет)\s*(?:\/|в|күн)|[хx×]\s?(\d+)(?!\s*\d)|кажд\p{L}*\s+(\d+)\s*ч|(\d+)\s*сағат\s+сайын|через\s+(\d+)\s*ч/iu.exec(cl); if (!m) return /однократ|1\s*раз|разово/iu.test(cl) ? 1 : 0; if (m[1]) return +m[1]; if (m[2]) return +m[2]; const q = +(m[3] || m[4] || m[5]); return q ? 24 / q : 0; })();
      const [a, b] = c.T.clauseBounds(text, h.s, h.e);
      h.cancelled = new RegExp(CANCEL, 'iu').test(cl) || (new RegExp(CANCEL + '[^.;\\n]{0,40}$', 'iu').test(text.slice(a, h.s)) && !/назначен\p{L}*[^.;\n]{0,40}$/iu.test(text.slice(a, h.s)) && !/^[^.;,\n]{0,20}(?:тағайынд|баста|назначен|начат)/iu.test(cl));
      h.neg = c.T.negated(text, h.s, h.e) && !h.cancelled; h.sent = text.slice(a, b);
      h.advice = h.field === 'recom' || h.type === 'recom' || /(?:рекоменд|ұсын)\p{L}*[^.\n]{0,80}$/iu.test(text.slice(a, h.s));
      h.past = ['morbi', 'vitae', 'allergy'].includes(h.field) || /(?:до\s+(?:поступ|госпит)|амбулаторно|ранее|дома|в\s+ЦРБ|на\s+догоспитальн)/iu.test(h.sent);
    }
    return (c._drugs = l);
  }
  E.drugs = drugs;
  const own = c => drugs(c).filter(h => !h.mother && !h.neg && h.field !== 'allergy' && !h.past);
  const inOrders = h => h.type === 'orders' || h.field === 'orders' || h.field === 'planTreat';

  // ── Доза на массу ────────────────────────────────────────────────────────────
  function weights(c) {
    const out = [];
    for (const x of c.find('(?:масс\\p{L}*(?:\\s+тела)?|(?<!\\p{L})вес(?!\\p{L})|салма\\p{L}*|(?<!\\p{L})m)[^\\d\\n;]{0,22}?(\\d{3,4}|\\d\\s\\d{3}|\\d{1,3}(?:[.,]\\d{1,3})?)\\s*(кг|г(?:р)?(?!\\p{L}))')) {
      const before = c.text.slice(Math.max(0, x.s - 25), x.e); if (/плацент|матк|плод\p{L}*\s+по\s+УЗИ|прибав|убыл|потер|дефицит|индекс/iu.test(before) || (c.newborn && c.M.isMother(x.s) && !/рожд|туған/iu.test(before))) continue;
      const v = c.T.num(x.m[1]) * (/кг/iu.test(x.m[2]) ? 1 : 0.001); if (v < 0.3 || v > 250) continue; const r = c.M.recAt(x.s); out.push({ kg: v, s: x.s, e: x.e, day: r ? r.day : null });
    }
    return out;
  }
  reg('DOS-01', c => {
    const ws = weights(c), bw = E.birthWeights(c).map(x => ({ kg: x.g / 1000, s: x.s, e: x.e, day: c.F.born ? c.F.born.day : null })), all = [...ws, ...bw];
    for (const h of own(c)) {
      const p = h.perKg; if (!p || /^(?:час|ч|мин)/.test(p.per) || h.advice || /(?:не\s+более|не\s+выше|максимальн\p{L}*|макс\.|max|аспайтын)/iu.test(h.clause)) continue; const [pf, pk] = fam(p.u), dose = p.v * pk;
      const cand = h.abs.filter(a => a.f === pf && !a.rate && !(a.i >= p.i && a.i < p.i + p.len) && Math.abs(a.i - p.i) < 70); if (!cand.length) continue;
      const own1 = /(?:на\s+масс\p{L}*|масса|вес|[×хx*]|на)\s*[:–-]?\s*(\d{1,3}(?:[.,]\d{1,3})?)\s*кг/iu.exec(h.clause.slice(p.i + p.len)) || /(?:масс\p{L}*|вес)[^\d;]{0,12}(\d{1,3}(?:[.,]\d{1,3})?)\s*кг/iu.exec(h.clause);
      const line = c.text.slice(h.s, h.end), list = own1 ? [{ kg: c.T.num(own1[1]), own: true }] : all; if (!list.length) continue;
      const fits = kg => cand.some(a => { const d = dose * kg, opt = [d]; if (h.freqN) { opt.push(d / h.freqN); if (a.daily) opt.push(d * h.freqN); } else if (/сут|день|тәул/.test(p.per)) opt.push(d / 2, d / 3, d / 4); return opt.some(o => Math.abs(a.v - o) <= Math.max(0.1 * o, 1e-9)); });
      // Масса, действовавшая на дату назначения, и ближайшие к ней: колебание массы — не ошибка дозы
      if (list.some(w => fits(w.kg))) continue;
      const near = own1 ? list[0] : (h.day && list.filter(w => w.day && w.day <= h.day).sort((x, y) => y.day - x.day)[0]) || list[0], kg = near.kg;
      if (!own1) { const span = list.map(w => w.kg), lo = Math.min(...span) * 0.95, hi = Math.max(...span) * 1.05; if (cand.some(a => { const w = a.v / dose, wf = h.freqN ? w * h.freqN : w; return (w >= lo && w <= hi) || (wf >= lo && wf <= hi); })) continue; }
      const a = cand[0], daily = /сут|день|тәул/.test(p.per), exp = dose * kg / (daily && h.freqN ? h.freqN : 1), unit = pf === 'мг' ? (exp >= 0.1 ? 'мг' : 'мкг') : 'ЕД', sh = v => { const q = unit === 'мкг' ? v * 1000 : v; return (Math.round(q * 100) / 100).toString().replace('.', ','); };
      c.add('DOS-01', { ev: [c.ev(h.s, Math.min(h.end, h.s + 200)), near.s !== undefined && c.lab(c.around(near.s, near.e, 120), 'масса')], msg: `${h.d.name}: ${String(p.v).replace('.', ',')} ${p.u}/кг${p.per ? '/' + p.per : ''} × ${String(Math.round(kg * 1000) / 1000).replace('.', ',')} кг${daily && h.freqN > 1 ? ` : ${h.freqN}` : ''} = ${sh(exp)} ${unit}, а записано ${a.raw}${line ? '' : ''}.` });
    }
  });
  reg('DOS-10', c => {
    for (const h of own(c)) { const lim = c.D.DOSE_LIMIT[h.d.name]; if (!lim || h.advice) continue;
      const a = h.abs.find(q => q.f === 'мг' && !q.rate && !q.daily && q.v > lim && !(/\dг$|\sг$/u.test(q.raw.trim()) && q.v >= 3e5) && /* граммы в сотнях — это масса пациента */ !/(?:масс\p{L}*|вес\p{L}*|(?<!\p{L})на|[×хx*])\s*(?:тела)?\s*[:–-]?\s*$/iu.test(h.clause.slice(0, q.i))); if (!a) continue;
      return c.add('DOS-10', { ev: [c.ev(h.s, Math.min(h.end, h.s + 200))], msg: `${h.d.name}: разовая доза ${a.raw.trim()} неправдоподобно велика. Проверьте единицы и порядок числа.` }); }
  });
  /** Срок назначения «с … по …». */
  const term = (c, h) => { const d = c.M.datesIn(h.e, h.end).filter(q => q.day); return d.length === 2 && d[1].day > d[0].day ? [d[0].day, d[1].day] : null; };
  const WAY = [/в\/в|внутривен/iu, /в\/м|внутримыш/iu, /п\/к|подкож/iu, /внутрь|per\s*os|табл|ішке/iu, /ингал|небул/iu];
  reg('DOS-11', c => {
    const l = own(c).filter(h => inOrders(h) && !h.cancelled && !h.advice && h.abs.length && c.text.slice(c.M.lineStart(h.s), h.s).replace(/^[\s\d.)а-я•*–-]*/u, '').length < 4).map(h => ({ h, t: term(c, h), w: WAY.findIndex(re => re.test(h.clause)) })).filter(x => x.t);
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i], b = l[j];
      if (a.h.d.name !== b.h.d.name || a.w !== b.w || a.w < 0 || Math.min(a.t[1], b.t[1]) - Math.max(a.t[0], b.t[0]) < 2 || /(?:нагруз|болюс|дополн|при\s+(?:бол|темпер|необход)|утр|вечер|ноч)/iu.test(a.h.clause + b.h.clause)) continue;
      return c.add('DOS-11', { ev: [c.ev(a.h.s, Math.min(a.h.end, a.h.s + 200)), c.ev(b.h.s, Math.min(b.h.end, b.h.s + 200))], msg: `${a.h.d.name} назначен двумя строками на одни и те же дни.` }); }
  });
  const CHANGE = /(?:увелич|повыш|сниж|уменьш|коррекц|скорректир|измен|титр|пересч|доза\s+до|до\s+дозы|переход\s+на|көтерілді|төмендетілді|өзгерт|нагрузочн|насыщающ|поддержив|затем|далее)/iu;
  reg('DOS-02', c => {
    const by = new Map(); for (const h of own(c)) if (!h.cancelled && !h.advice) { if (!by.has(h.d.name)) by.set(h.d.name, []); by.get(h.d.name).push(h); }
    for (const [name, l] of by) {
      if (/^(?:норэпинефрин|эпинефрин|допамин|добутамин|фенилэфрин|нитроглицерин|пропофол|инсулин|окситоцин)$/.test(name) && l.some(h => (h.perKg && /^(?:мин|ч)/.test(h.perKg.per)) || h.abs.some(q => q.rate) || /титр|инфузомат|постоянн/iu.test(h.clause))) continue; // скорость меняют по эффекту
      const A = l.filter(h => inOrders(h) && (h.abs.length || h.perKg)), B = l.filter(h => !inOrders(h) && (h.abs.length || h.perKg)); if (!A.length || !B.length) continue;
      // Изменение дозы описано без новой цифры («доза увеличена») — сравнивать не с чем
      if (l.some(h => CHANGE.test(h.sent) && !h.abs.length && !h.perKg)) continue;
      for (const b of B) { if (CHANGE.test(b.sent)) continue; if (l.some(h => h !== b && CHANGE.test(h.sent) && b.abs.length && h.abs.some(q => q.f === b.abs[0].f && Math.abs(q.v - b.abs[0].v) <= 0.05 * q.v))) continue;
        const cmp = (x, y) => Math.abs(x - y) <= 0.05 * Math.max(x, y); let bad = null;
        const aa = A.flatMap(h => h.abs.filter(q => !q.rate).map(q => ({ ...q, h }))), ba = b.abs.filter(q => !q.rate);
        if (aa.length && ba.length) { const q = ba[0]; const same = aa.filter(x => x.f === q.f); if (same.length && !same.some(x => cmp(x.v, q.v) || (!b.freqN && cmp(x.v * (x.h.freqN || 1), q.v)) || (b.freqN && cmp(x.v, q.v * b.freqN)) || (x.h.freqN && b.freqN && cmp(x.v * x.h.freqN, q.v * b.freqN)))) bad = [same[0].h, same[0].raw, q.raw]; }
        else if (b.perKg) { const pk = A.filter(h => h.perKg && fam(h.perKg.u)[0] === fam(b.perKg.u)[0] && (h.perKg.per || '')[0] === (b.perKg.per || '')[0]); const v = h => h.perKg.v * fam(h.perKg.u)[1]; if (pk.length && !pk.some(h => cmp(v(h), v(b)))) bad = [pk[0], `${pk[0].perKg.v} ${pk[0].perKg.u}/кг`, `${b.perKg.v} ${b.perKg.u}/кг`]; }
        if (bad) { c.add('DOS-02', { ev: [c.lab(c.ev(bad[0].s, Math.min(bad[0].end, bad[0].s + 160)), 'назначение'), c.lab(c.around(b.s, Math.min(b.end, b.e + 80), 180), c.recName(b.rec))], msg: `${name}: в назначении ${bad[1]}, в записи «${c.recName(b.rec)}» — ${bad[2]}. Изменение дозы не описано.` }); break; }
      }
    }
  });
  reg('DOS-03', c => {
    const bad = [];
    for (const h of own(c)) { if (h.type !== 'orders' || h.cancelled || h.advice || /^\s*(?:орнына|ауыстыр)/iu.test(h.clause) || /(?:вместо|замен\p{L}*|после)\s*$/iu.test(h.pre)) continue;
      const T2 = table(c.text), line = T2.slice(h.s, h.end), full = T2.slice(c.M.lineStart(h.s), h.end), miss = [];
      if (/раствор\p{L}*\s*$|на\s*$/iu.test(h.pre) && /физ|глюкоз|натри/iu.test(h.d.name)) continue;
      if (!h.perKg && !h.abs.length && !h.vol) miss.push('доза'); if (!ROUTE.test(full)) miss.push('путь введения'); if (!FREQ.test(line)) miss.push('кратность или скорость');
      // Таблица: недостающее может стоять в соседних строках той же ячейки — считаем только явно неполные назначения
      if (miss.length) bad.push({ h, miss }); }
    if (bad.length) c.add('DOS-03', { ev: bad.slice(0, 6).map(x => c.ev(c.M.lineStart(x.h.s) > x.h.s - 12 ? c.M.lineStart(x.h.s) : x.h.s, Math.max(x.h.end, x.h.e))), msg: bad.slice(0, 5).map(x => `${x.h.d.name} — ${x.miss.join(', ')}`).join('; ') + (bad.length > 5 ? `; и ещё ${bad.length - 5}` : '') + '.', title: bad.length > 1 ? 'Назначения без дозы, пути или кратности' : undefined, fix: bad.slice(0, 5).map(x => `${x.h.d.name}: ${x.miss.map(m => `[указать: ${m}]`).join(', ')}`).join('; ') + '.' });
  });
  reg('DOS-04', c => {
    const l = own(c), stops = [];
    for (const h of l) { const ds = c.M.datesIn(h.e, h.end).filter(d => d.day);
      if (h.cancelled) { const x = new RegExp(CANCEL, 'iu').exec(h.clause), near = x && ds.find(d => d.start - h.e >= x.index - 14) || ds[ds.length - 1]; const day = near ? near.day : h.day; if (day && h.type !== 'epi') stops.push({ h, day }); }
      else if (inOrders(h) && ds.length >= 2 && ds[1].day > ds[0].day) stops.push({ h, day: ds[ds.length - 1].day, range: true }); }
    const done = new Set();
    for (const s of stops) { if (done.has(s.h.d.name)) continue;
      const later = l.filter(h => h.d === s.h.d && h !== s.h && ['diary', 'head', 'cons', 'orders'].includes(h.type) && !h.cancelled && !h.advice);
      if (later.some(h => (inOrders(h) || /(?:назначен|возобнов|повторно|вновь|қайта)/iu.test(h.sent)) && c.M.datesIn(h.s, h.end).some(d => d.day && d.day >= s.day) && h !== s.h && !(s.range && h.s === s.h.s))) continue;
      const bad = later.find(h => h.type !== 'orders' && h.day && h.day > s.day && /(?:получа|продолж|лечени|терапи|на\s+фоне|вводится|ввод|назначени|антибак|в\/в|в\/м|день|сут|алуда|ем|жалғас)/iu.test(h.sent + ' ' + (h.field || '')) && !/(?:получал|ранее|курс\s+(?:заверш|законч|проведен)|после\s+(?:отмен|курса)|возобнов|вновь|повторно\s+назнач|назначен|завершил)/iu.test(h.sent));
      if (bad) { done.add(s.h.d.name); c.add('DOS-04', { ev: [c.lab(c.around(s.h.s, Math.min(s.h.end, s.h.e + 120), 200), s.range ? 'окончание по листу назначений' : 'отмена'), c.lab(c.around(bad.s, bad.e, 180), c.recName(bad.rec))], msg: `${s.h.d.name}: ${s.range ? 'по листу назначений окончен' : 'отменён'} ${c.T.fmtDay(s.day)}, а в записи ${c.T.fmtDay(bad.day)} указан как текущее лечение.` }); } }
  });
  reg('DOS-05', c => {
    const er = E.epiRange(c); if (!er) return; if (!c.recs('orders').length && c.recs('diary').length < 2) return;
    const l = drugs(c).filter(h => !h.mother), seen = new Set(), bad = [];
    for (const h of l) { if (h.s < er[0] || h.s >= er[1] || h.advice || h.neg || h.past || h.cancelled || seen.has(h.d.name)) continue; seen.add(h.d.name);
      const f = c.M.fieldAt(h.s), ok = (f && f.name === 'treat') || /(?:лечен|терапи|получал|проведен|проводил|введ|ем|алды)/iu.test(h.sent); if (!ok || (f && ['recom', 'morbi', 'vitae', 'complaints', 'allergy', 'labs'].includes(f.name))) continue;
      if (/наркоз|анестези|премедикац|интраоперац/iu.test(h.sent)) continue;
      if (/(?:продолж|приём|прием)\p{L}*\s+(?:дома|амбулатор)|после\s+выписки|дома/iu.test(h.sent)) continue;
      const out = l.some(q => (q.s < er[0] || q.s >= er[1]) && q.d.name === h.d.name && q.field !== 'allergy' && !q.neg); if (!out) bad.push(h); }
    if (bad.length) c.add('DOS-05', { ev: bad.slice(0, 5).map(h => c.around(h.s, h.e, 180)), msg: `В эпикризе указано лечение, которого нет в назначениях и дневниках: ${bad.map(h => h.d.name).join(', ')}.` });
  });

  // ── Антибиотики ──────────────────────────────────────────────────────────────
  const INDIC = '(?:\\p{L}*(?:эндометрит|дивертикулит|холангит|оофорит|сальпингит|тонзиллит|гайморит|эндокардит|медиастинит|кератит|конъюнктивит|везикулит|простатит|уретрит|эпидидимит|вагиноз|вагинит|цервицит|лимфаденит|лимфангит|блефарит|дакриоцистит|мастоидит|периостит|пародонтит|пульпит))\\p{L}*|уросепсис\\p{L}*|туберкул[её]з\\p{L}*|рожа|бруцелл[её]з\\p{L}*|сифилис\\p{L}*|гоноре\\p{L}*|хламиди\\p{L}*|микоплазм\\p{L}*|ам[её]биаз\\p{L}*|лямблиоз\\p{L}*|сальмонелл[её]з\\p{L}*|дизентери\\p{L}*|шигелл[её]з\\p{L}*|скарлатин\\p{L}*|коклюш\\p{L}*|дифтери\\p{L}*|боррелиоз\\p{L}*|болезн\\p{L}*\\s+Лайма|туляреми\\p{L}*|сибирск\\p{L}*\\s+язв\\p{L}*|нагноени\\p{L}*|фурункул\\p{L}*|карбункул\\p{L}*|панариц\\p{L}*|парапроктит\\p{L}*|эмпием\\p{L}*|гангрен\\p{L}*|септическ\\p{L}*|открыт\\p{L}*\\s+перелом\\p{L}*|(?:укушенн|рван|размозж|загрязн[её]нн|огнестрельн)\\p{L}*\\s+ран\\p{L}*|разрыв\\p{L}*\\s+плодн\\p{L}*\\s+(?:оболоч|пузыр)\\p{L}*|ПРПО|ДРПО|ДИВ|отхождени\\p{L}*\\s+вод|HP|Хеликобактер\\p{L}*|эрадикаци\\p{L}*|печ[её]ночн\\p{L}*\\s+энцефалопати\\p{L}*|муковисцидоз\\p{L}*|бронхоэктаз\\p{L}*|бронхоэктатическ\\p{L}*|акне|розацеа|импетиго|пиодерми\\p{L}*|инфекц\\p{L}*|сепсис\\p{L}*|пневмони\\p{L}*|менингит\\p{L}*|НЭК|энтероколит\\p{L}*|перитонит\\p{L}*|аппендицит\\p{L}*|холецистит\\p{L}*|пиелонефрит\\p{L}*|цистит\\p{L}*|абсцесс\\p{L}*|флегмон\\p{L}*|гной\\p{L}*|гнойн\\p{L}*|воспал\\p{L}*|хориоамнионит\\p{L}*|эндометрит\\p{L}*|бронхит\\p{L}*|отит\\p{L}*|синусит\\p{L}*|тонзиллит\\p{L}*|рожист\\p{L}*|профилактик\\p{L}*|антибиотикопрофилактик\\p{L}*|безводн\\p{L}*|лихорад\\p{L}*|фебрил\\p{L}*|лейкоцитоз\\p{L}*|бактери(?:еми|ури)\\p{L}*|рост\\s+(?:[A-Z]|кокк|палоч|флор|\\p{L}+\\s+aureus)|жұқпа\\p{L}*|қабыну\\p{L}*|инфицирован\\p{L}*|остеомиелит\\p{L}*|панкреатит\\p{L}*|перфорац\\p{L}*|хеликобактер\\p{L}*|H\\.?\\s?pylori|омфалит\\p{L}*|мастит\\p{L}*|ХОБЛ|обострени\\p{L}*\\s+ХОБЛ';
  // При вирусной инфекции сама лихорадка или слово «инфекция» показанием к антибиотику не служат
  const VIRAL = 'ОРВИ|ОРЗ|ЖРВИ|грипп\\p{L}*|(?:остр\\p{L}*\\s+)?(?:респираторн\\p{L}*|вирусн\\p{L}*)\\s+(?:вирусн\\p{L}*\\s+)?инфекци\\p{L}*|инфекци\\p{L}*\\s+верхних\\s+дыхательных';
  const indicated = c => { const viral = !!c.affirmed(VIRAL), a = c.find(INDIC).find(x => !/^\s*(?:\([^)]*\)\s*)?(?:отделен|стационар|больниц|бокс|блок)/iu.test(c.text.slice(x.e, x.e + 40)) && !(viral && /^(?:инфекц|лихорад|фебрил|жұқпа|воспал)/iu.test(x.m[0])) && !c.T.negated(c.text, x.s, x.e) && !(/^безводн/iu.test(x.m[0]) && +(/^[^.\n\d]{0,30}(\d{1,3})\s*(?:ч|сағ)/iu.exec(c.text.slice(x.e, x.e + 40)) || [0, 99])[1] < 12) && !(c.newborn && c.M.isMother(x.s) && !/хориоамн|безводн|инфекц|лихорад|инфицир/iu.test(x.m[0])) && !['allergy', 'vitae'].includes((c.M.fieldAt(x.s) || {}).name)); if (a) return true;
    if (E.diagnoses(c).some(d => d.codes.some(q => /^(?:A|B(?:2[0-4]|3[5-9]|[4-8]|9[56])|G0[0-9]|H66|I33|J1[3-8]|J2[0-2]|J3[69]|J8[56]|K3[5-7]|K57|K6[157]|K81|K83|L0|L97|M0[01]|M86|N1[0-2]|N30|N39|N4[15]|N7|O08|O23|O41|O42|O8[56]|O91|P3[5-9]|P77|S\d1|T79\.3|T81\.4|T8[2-5])/.test(q.code)))) return true;
    return labs(c).some(x => (x.key === 'crp' && x.v >= 10) || (x.key === 'pct' && x.v >= 0.5)); };
  reg('DOS-06', c => {
    const l = own(c).filter(h => h.d.abx && !h.cancelled && !h.advice && (inOrders(h) || h.field === 'treat' || /назнач|начат|получа|терапи|ввод|тағайынд/iu.test(h.sent))); if (!l.length || indicated(c)) return;
    const u = [...new Map(l.map(h => [h.d.name, h])).values()]; c.add('DOS-06', { ev: u.slice(0, 4).map(h => c.around(h.s, Math.min(h.end, h.e + 80), 180)), msg: `${u.map(h => h.d.name).join(', ')}: показание к антибактериальной терапии в карте не найдено.` });
  });
  const REASON = /(?:посев|чувствит|отсутств\p{L}*\s+(?:эффект|динамик)|без\s+эффекта|эффект\p{L}*[^.\n]{0,40}(?<!\p{L})нет(?!\p{L})|нет\s+(?:эффект|динамик)|поэтому|так\s+как|т\.\s?к\.|поскольку|вырос|әсер\p{L}*[^.\n]{0,20}(?:жоқ|болма)|төзімді|сезімтал|неэффектив|нараст|(?:рост|повыш)\p{L}*|ухудш|аллерг|реакц|сохран\p{L}*\s+(?:лихор|фебр)|устойчив|резистент|деэскалац|в\s+связи|учитывая|с\s+уч[её]том|по\s+результат|лейкоцитоз|расшир\p{L}*\s+спектр|по\s+решению|на\s+основании|отрицательн\p{L}*\s+динамик|ввиду|из-за|байланысты|себебі|нәтижес)/iu;
  reg('DOS-07', c => {
    const at = c.find('(?:смен\\p{L}*|замен\\p{L}*|ротаци\\p{L}*|коррекци\\p{L}*)\\s+(?:антибактериальн\\p{L}*\\s+(?:терапи\\p{L}*|препарат\\p{L}*)|антибиотик\\p{L}*|антибиотикотерапи\\p{L}*|АБТ|а\\/б)|антибиотик\\p{L}*\\s+ауыстыр\\p{L}*|(?:антибактериальн\\p{L}*\\s+терапи\\p{L}*|антибиотик\\p{L}*)\\s+(?:сменен|измен[её]н|заменен|заменён|скорректирован)\\p{L}*').find(x => !c.T.negated(c.text, x.s, x.e)); let hit = null;
    const block = r => c.text.slice(r.start, r.end);
    if (at) { const r = c.M.recAt(at.s); if (!REASON.test(block(r))) hit = { s: at.s, e: at.e, r }; }
    if (!hit) { const l = own(c).filter(h => h.d.abx && !h.advice && h.type !== 'epi');
      for (const x of l.filter(h => h.cancelled && h.type !== 'orders')) { const y = l.find(h => h.rec === x.rec && h.d !== x.d && !h.cancelled && (/назнач|начат|добавл|переход|на\s*$|тағайынд/iu.test(c.text.slice(Math.max(h.rec.start, h.s - 60), h.s)) || /^[^.\n]{0,20}(?:тағайынд|баста|назначен|начат)/iu.test(c.text.slice(h.e, h.e + 40)))); if (y && !REASON.test(block(x.rec)) && l.some(h => h.d === x.d && h.s < x.s)) { hit = { s: Math.min(x.s, y.s), e: Math.max(x.e, y.e), r: x.rec }; break; } }
      if (!hit) for (const x of c.find('(\\p{L}{5,})\\s+(?:замен[её]н|сменен|сменён|ауыстырылды)\\s+на\\s+(\\p{L}{5,})')) { const r = c.M.recAt(x.s); if (l.some(h => h.s === x.s) && !REASON.test(block(r))) { hit = { s: x.s, e: x.e, r }; break; } } }
    if (!hit) return; const j = c.recs('just', 'cons', 'stageEpi').some(r => /(?:смен|замен)\p{L}*[^.\n]{0,60}(?:антиб|АБТ)/iu.test(r.text) && REASON.test(r.text)); if (j) return;
    c.add('DOS-07', { ev: [c.around(hit.s, hit.e, 240)], msg: `Антибактериальный препарат сменён (${c.recName(hit.r)}), причина в записи не указана.` });
  });
  reg('DOS-08', c => {
    const al = [];
    for (const x of c.find('аллерг\\p{L}*|непереносимост\\p{L}*')) { if (c.newborn && c.M.isMother(x.s)) continue; const e = Math.min(c.M.lineEnd(x.e), x.e + 170), s0 = c.M.lineStart(x.s), seg = c.text.slice(x.e, e).split(/(?<=\p{L}{3})\.\s/u)[0];
      if (/^[^.\n]{0,30}(?:не\s+отягощ|отрица|не\s+отмеч|спокоен|без\s+особ|жоқ|не\s+выяв)/iu.test(seg) && !/кроме|за\s+исключ/iu.test(seg)) continue;
      const span = [s0 < x.s - 80 ? x.s - 80 : s0, x.e + seg.length];
      // «на пенициллин — нет, переносит хорошо», «аллергия исключена аллергологом»; тошнота — непереносимость, а не аллергия
      if (/(?:исключен|не\s+подтвер|снят[аоы]?(?!\p{L}))\p{L}*/iu.test(c.text.slice(span[0], span[1])) || /[–—-]\s*(?:нет|жоқ)(?!\p{L})|переносит\s+(?:хорошо|удовл)/iu.test(seg)) continue;
      const mild = /(?:тошнот|рвот|диаре|изжог|головокруж|боль?\s+в\s+(?:желуд|эпиг))/iu.test(seg) && !/(?:сып|отёк|отек|шок|анафил|крапив|зуд|бронхосп|удуш|Лайелл|Стивенс|тромбоцитопен|бөртпе|ісін)/iu.test(seg);
      const severe = /(?:анафил|шок|отёк\p{L}*\s+Квинке|отек\p{L}*\s+Квинке|ангио|бронхосп|удуш|Лайелл|Стивенс)/iu.test(c.text.slice(span[0], span[1])), rec = c.M.recAt(x.s), inside = !!rec && ['diary', 'head', 'cons'].includes(rec.type);
      for (const d of c.D.DRUGS) for (const m of c.find('(?:' + d.re + ')(?!\\p{L})', span[0], span[1])) if (!c.T.negated(c.text, m.s, m.e)) al.push({ drug: d, group: mild ? '' : d.group, mild, severe, inside, s: x.s, e: Math.max(m.e, x.e) });
      for (const [g, re] of c.D.ALLERGY_GROUPS) for (const m of c.find('(?:' + re + ')(?!\\p{L})', span[0], span[1])) if (!c.T.negated(c.text, m.s, m.e)) al.push({ group: g, severe, s: x.s, e: Math.max(m.e, x.e) }); }
    if (!al.length) return; const done = new Set(), dg = drugs(c); let beta = false;
    const KIN = { опиоиды: ['опиаты', 'фенилпиперидины'] };
    for (const h of own(c)) { if (h.cancelled || done.has(h.d.name) || /(?:противопоказ|не\s+назнач|исключить|запрещ|аллерг)/iu.test(h.sent)) continue;
      const a = al.find(q => (q.drug && q.drug.name === h.d.name) || (q.group && (q.group === h.d.group || (KIN[q.group] || []).includes(h.d.group)))); if (!a) {
        // Пенициллин → цефалоспорин: не запрет, а повод показать, что риск оценён; только при тяжёлой реакции
        const p = !beta && !h.advice && h.d.group === 'цефалоспорины' && al.find(q => q.group === 'пенициллины' && q.severe); if (p && !c.has('перекр[её]стн\\p{L}*|аллергопроб\\p{L}*|кожн\\p{L}*\\s+проб\\p{L}*|консультаци\\p{L}*\\s+аллерголог\\p{L}*|осмотр\\p{L}*\\s+аллерголог\\p{L}*')) { beta = true; c.add('DOS-08', { severity: 'medium', ev: [c.lab(c.around(p.s, p.e, 200), 'аллергия'), c.lab(c.around(h.s, Math.min(h.end, h.e + 60), 180), 'назначение')], msg: `Тяжёлая реакция на пенициллины в анамнезе, назначен ${h.d.name}. Оценка риска перекрёстной реакции в тексте не найдена.`, fix: 'Если риск оценён — указать, как: [указать]. Решение о препарате принимает врач.' }); }
        continue; }
      // Реакция возникла в стационаре, и препарат отменён: прежнее назначение не ошибка
      if (a.inside && (h.s < a.s || dg.some(q => q.d.name === h.d.name && q.cancelled && q.s >= a.s - 200))) continue;
      if ( (h.s >= a.s && h.s <= a.e)) continue; done.add(h.d.name);
      const exact = a.drug && a.drug.name === h.d.name;
      c.add('DOS-08', { ev: [c.lab(c.around(a.s, a.e, 200), 'аллергия'), c.lab(c.around(h.s, Math.min(h.end, h.e + 60), 180), 'назначение')], msg: exact ? `В карте указана ${a.mild ? 'непереносимость' : 'аллергия'}: ${h.d.name}, а препарат ${h.advice ? 'рекомендован при выписке' : 'назначен'}.` : `В карте указана аллергия: ${a.drug ? a.drug.name + ' (' + a.group + ')' : a.group}, а ${h.advice ? 'при выписке рекомендован' : 'назначен'} ${h.d.name} из той же группы.` }); }
  });

  // ── Анализы ──────────────────────────────────────────────────────────────────
  /** Строка с результатом: «ОАК 11.05.2026: …», «СРБ от 10.02: …» — где бы она ни стояла. */
  const LABLINE = /^[\s•*\d.)-]*(?:ОАК|БАК|ОАМ|БХАК|КЩС|КОС|СРБ|ЖҚА|ЖЗА|коагулограмм|общ\p{L}*\s+анализ|биохим|клинич\p{L}*\s+анализ|анализ|прокальц|электролит|қан\p{L}*\s+талдау|талдау)[^:\n]{0,45}[:–-]/iu;
  function labs(c) {
    if (c._labs) return c._labs; const out = [], { M } = c;
    const text = table(c.text), URINE = ['wbc', 'rbc', 'glu', 'tp', 'bil', 'hb'];
    for (const lab of c.D.LABS) for (const x of c.find('(?:' + lab.re + ')(?![\\p{L}\\d])')) {
      const le = M.lineEnd(x.e), own1 = M.dates.find(d => d.day && !d.partial && d.start >= x.e && d.start - x.e <= 24 && /^\s*(?:профил\p{L}*|крови|кривая|в\s+динамике|\s)*$/iu.test(text.slice(x.e, d.start))) || M.dates.find(d => d.day && d.start >= x.e && d.start - x.e <= 24 && /^\s*(?:от|за|\(|(?:,\s*)?(?:г|ммоль|мкмоль|мг|Ед|мм|тыс)\/?[\p{L}\d]*\s*\||\|)?\s*$/iu.test(text.slice(x.e, d.start))), skip = own1 ? own1.end - x.e + /^\s*(?:г\.?)?\s*\)?/u.exec(text.slice(own1.end, le))[0].length : 0;
      // Ряд «Hb 10.02 — 104, 12.02 — 98»: у каждого значения своя дата
      const row = []; for (let p = x.e, k = 0; k < 12; k++) { const d = M.dates.find(q => q.day && q.start >= p && q.start <= p + (k ? 14 : 34) && q.end < le); if (!d || !(k ? /^\s*(?:г\/л|%|ммоль\/л|мкмоль\/л|мг\/л|ч)?\s*[,;|]\s*(?:и\s+)?$/iu : /^[^\d;|]*$/u).test(text.slice(p, d.start))) break; const v = /^\s*(?:г\.?|ж\.?)?\s*(?:күні)?\s*(?:[–—:|-]\s*)?(\d+(?:[.,]\d+)?)(?![\d]|[.,:]\d)/iu.exec(text.slice(d.end, Math.min(le, d.end + 26))); if (!v) break; p = d.end + v[0].length; row.push({ d, v: v[1], s: d.start, e: p }); }
      if (row.length > 1) { const r = M.recAt(x.s); for (const q of row) out.push({ key: null, s: q === row[0] ? x.s : q.s, e: q.e, end: q.e, v: c.T.num(q.v), raw: q.v, unit: '', ref: null, out: false, rec: r, day: q.d.day, implied: false, src: !!r && (r.type === 'labs' || (M.fieldAt(x.s) || {}).name === 'labs' && r.type !== 'epi') }); for (const o of out) if (o.key === null) { o.key = lab.key; o.name = lab.name; } continue; }
      const tail0 = text.slice(x.e, Math.min(le, x.e + 110)), tail = ' '.repeat(skip) + tail0.slice(skip);
      const m = /^(?:[^\d\n;]{0,38}?)(?<![\d.,/])(\d+(?:[.,]\d+)?)(?![\d]|[.,]\d|\s*[:.]\d{2}\.|\.\d{2}|\/\d{1,2}\/|-\d{2}-\d{2})\s*(?:([x×х*]\s*10\s*[\^*]?\s*\d{1,2}\s*\/\s*л|г\/л|ммоль\/л|мкмоль\/л|мг\/л|мг\/дл|тыс\p{L}*(?:\/мкл)?|%|Ед\/л|нг\/мл|мм\/ч(?:ас)?|пг\/мл|с(?:ек)?(?!\p{L}))?)?/iu.exec(tail); if (!m) continue;
      const gap = m[0].slice(0, m[0].indexOf(m[1])); if (/[,.]\s*\p{L}|\p{L}{9,}|[|\t].*[|\t].*\p{L}|(?:до|норма|реф|ниже|выше|менее|более|порог)\s*$/iu.test(gap)) continue;
      const rest = tail.slice(m[0].length), rf = /^[^\d\n]{0,22}?(?:норм\p{L}*|реф\p{L}*|N|[(\[|\t])[^\d\n;]{0,14}?(\d+(?:[.,]\d+)?)\s*[-–—]\s*(\d+(?:[.,]\d+)?)|^[^\d\n]{0,22}?(?:норм\p{L}*|реф\p{L}*|N|[(\[|])[^\d\n;]{0,10}?(?:до|<|менее)\s*(\d+(?:[.,]\d+)?)/iu.exec(rest);
      // Моча и полуколичественные ответы («глюкоза 2+», «лейкоциты 2 в п/зр») — не показатели крови
      if (/^\s*(?:[-–—]\s*\d+\s*)?(?:\+|в\s+п(?:оле|\/)|п\/з|к\/а)/iu.test(rest)) continue;
      if (lab.key === 'glu' && /(?:инфузи\p{L}*|раствор\p{L}*|р-р\p{L}*|болюс\p{L}*|введен\p{L}*|дотаци\p{L}*|нагрузк\p{L}*)\s*$/iu.test(text.slice(Math.max(0, x.s - 25), x.s))) continue; // «инфузия глюкозы 19–22 июня» — лечение, а не анализ
      if (/(?:ликвор\p{L}*|СМЖ|мокрот\p{L}*|моч[иае]|плевральн\p{L}*|асцитическ\p{L}*)\s*[:–-]?\s*$/iu.test(gap) || (lab.key === 'glu' && /(?:после\s+(?:еды|нагрузк|завтрак|обед|ужин)|постпрандиал|через\s+\d+\s*ч|перед\s+сном)/iu.test(rest.slice(0, 60)))) continue;
      if (URINE.includes(lab.key)) { const src = [...text.slice(M.lineStart(x.s), x.s).matchAll(/(ОАМ|(?<!\p{L})моч\p{L}*|(?<!\p{L})зәр|ликвор|СМЖ|копрогр)|(ОАК|кров|қан(?!\p{L})|биохим|БАК|ЖҚА|б\/х)/giu)].pop(); if (src && src[1]) continue; }
      const v = c.T.num(m[1]), ref = rf ? (rf[3] ? [0, c.T.num(rf[3])] : [c.T.num(rf[1]), c.T.num(rf[2])]) : null, fl = /^[^\d\n;,]{0,10}(↑|↓|(?<!\p{L})[HL](?!\p{L})|\(?(?:повышен|снижен|выше\s+нормы|ниже\s+нормы)\p{L}*)/u.exec(rest) || /^[^\d\n;,]{0,3}(↑|↓)/u.exec(tail);
      const r = M.recAt(x.s); let day = own1 ? own1.day : null; const ls = M.lineStart(x.s), ve = x.e + m[0].length;
      if (!day) { const nx = M.dates.find(d => d.day && d.start >= ve && d.start - ve <= 16 && /^[^\d\n;,]{0,6}(?:\(\s*(?:от\s*)?|от\s+)$/iu.test(text.slice(ve, d.start))); if (nx) day = nx.day; }
      if (!day) { // дата слева: в разделе анализов — по всей строке, во врачебном тексте — только в пределах той же части предложения
        const labRow = r && r.type === 'labs', from = labRow ? ls : Math.max(ls, text.lastIndexOf(';', x.s) + 1, ...[...text.slice(ls, x.s).matchAll(/\.\s+(?=\p{Lu})/gu)].map(q => ls + q.index + 1));
        const ds = M.datesIn(from, x.s).filter(d => d.day && !(r && r.date === d && !labRow && r.type !== 'diary')); if (ds.length) day = ds[ds.length - 1].day; else if (!labRow && M.datesIn(ls, le).filter(d => d.day && !(r && r.date === d)).length) day = undefined; }
      if (day === null) { let p = ls; for (let k = 0; k < 25 && p > (r ? r.start : 0) && !day; k++) { const pe = p - 1, ps = M.lineStart(pe); const line = text.slice(ps, pe); if (!line.trim() && k > 1) break; const d2 = M.datesIn(ps, pe).filter(d => d.day); if (d2.length === 1 && /ОАК|БАК|анализ|биохим|КЩС|КОС|лаб|крови|от|талдау|зертх|показат/iu.test(line)) day = d2[0].day; else if (d2.length > 1) break; p = ps; } }
      let implied = false; if (day === null && r && r.type !== 'epi' && r.type !== 'passport') { day = r.day; implied = true; }
      out.push({ key: lab.key, name: lab.name, s: x.s, e: x.e + m[0].length, end: rf ? x.e + m[0].length + rf[0].length + (rest[rf[0].length] === ')' ? 1 : 0) : x.e + m[0].length, v, raw: m[1], unit: (m[2] || '').toLowerCase().replace(/\s/g, ''), ref, out: ref ? v < ref[0] || v > ref[1] : !!fl, rec: r, day, implied, src: r && (r.type === 'labs' || (M.fieldAt(x.s) || {}).name === 'labs' && r.type !== 'epi' || !/epi/i.test(r.type) && LABLINE.test(text.slice(ls, le))) });
    }
    return (c._labs = out.sort((a, b) => a.s - b.s));
  }
  E.labs = labs;
  reg('LAB-01', c => {
    const plans = []; for (const r of c.R) for (const f of r.fields) if (['planExam', 'planBoth'].includes(f.name)) { let e = f.end; const p = c.text.slice(f.start, e).split(/\n\s*\n|(?<=[.\n])\s*(?:План\s+лечен|Лечение|Врач|Леч\.|Назначен|Консультац\p{L}*\s*:)/u)[0]; e = f.start + p.length; if (/^(?:обследование)/iu.test(f.label) && (/проведен/iu.test(p) || c.M.datesIn(f.labelEnd, e).some(d => d.day))) continue; plans.push([f.labelEnd, e]); }
    for (const x of c.find('(?:назначен\\p{L}*|рекомендован\\p{L}*|показан\\p{L}*|запланирован\\p{L}*)\\s+(?=(?:' + c.D.STUDIES.map(s => '(?:' + s.re + ')').join('|') + '))')) { const r = c.M.recAt(x.s); if (r && ['epi', 'recom'].includes(r.type)) continue; const [, b] = c.T.clauseBounds(c.text, x.s, x.e); plans.push([x.e, b]); }
    // Пациент ушёл до завершения обследования или отказался от него
    if (!plans.length || c.has('(?:выписан\\p{L}*|уш[её]л|покинул\\p{L}*)[^.\\n]{0,60}(?:по\\s+(?:собственн|личн|желани|настояни|требовани)|самовольно|под\\s+расписк|отказ)\\p{L}*|отказ\\p{L}*\\s+(?:пациент\\p{L}*\\s+)?от\\s+(?:дальнейш\\p{L}*\\s+)?(?:обследовани|госпитализаци|стационарн|лечени)\\p{L}*')) return; const bad = [], inPlan = p => plans.some(([s, e]) => p >= s && p < e), seen = new Set();
    for (const st of c.D.STUDIES) { if (seen.has(st.name)) continue;
      const hit = plans.map(([s, e]) => c.find('(?:' + st.re + ')', s, e)[0]).find(Boolean); if (!hit) continue; seen.add(st.name);
      if (/(?:при\s+(?:необход|показан|ухудш)|по\s+показани|после\s+выписки|амбулаторно|решить\s+вопрос)/iu.test(c.text.slice(...c.T.clauseBounds(c.text, hit.s, hit.e)).slice(0, 200)) && /(?:при\s+(?:необход|показан|ухудш)|по\s+показани)/iu.test(c.text.slice(hit.e, hit.e + 30))) continue;
      const other = c.find('(?:' + st.re + ')').some(x => !inPlan(x.s) && !['recom'].includes((c.M.fieldAt(x.s) || {}).name) && !/(?:назначен\p{L}*|планир\p{L}*|показан\p{L}*|рекоменд\p{L}*|взят\p{L}*\s+(?:на|кров)|ожида\p{L}*|в\s+работе|контроль)[^.\n]{0,50}$/iu.test(c.text.slice(Math.max(c.M.lineStart(x.s), x.s - 60), x.s)) && !/^[^.;\n]{0,40}(?:в\s+работе|ожида|не\s+готов|назначен|запланир)/iu.test(c.text.slice(x.e, x.e + 60)));
      const res = st.res && c.find('(?:' + st.res + ')[^\\n]{0,25}?\\d').some(x => !inPlan(x.s) && !(c.newborn && c.M.isMother(x.s)));
      if (!other && !res) bad.push({ st, hit }); }
    if (bad.length) c.add('LAB-01', { ev: bad.slice(0, 5).map(x => c.around(x.hit.s, x.hit.e, 200)), msg: `Назначено, но результата в тексте нет: ${bad.map(x => x.st.name).join(', ')}.`, title: bad.length > 1 ? 'Назначенные исследования без результата' : undefined });
  });
  reg('LAB-02', c => {
    const l = labs(c).filter(x => x.day && !(c.newborn && c.M.isMother(x.s))), done = new Set();
    const A = l.filter(x => x.src), B = l.filter(x => !x.src && x.rec && ['epi', 'diary', 'just', 'cons', 'stageEpi', 'head', 'deathEpi'].includes(x.rec.type)), bad = [];
    for (const b of B) { if (done.has(b.key + b.day)) continue;
      // Дата у значения в записи не указана: врач мог сослаться на более ранний анализ — это не расхождение
      if (b.implied && A.some(a => a.key === b.key && a.v === b.v)) continue;
      const same = A.filter(a => a.key === b.key && a.day === b.day && (!a.unit || !b.unit || a.unit === b.unit)); if (!same.length) continue;
      // 14,1 г/дл = 141 г/л; 0,41 = 41 %
      if (['hb', 'ht', 'tp'].includes(b.key) && same.some(a => [10, 100].some(k => Math.abs(a.v - b.v * k) <= 0.06 * k || Math.abs(b.v - a.v * k) <= 0.06 * k)) && (b.key !== 'hb' || /г\/дл|g\/dl/iu.test(c.text.slice(b.s, b.e + 12) + c.text.slice(same[0].s, same[0].e + 12)))) continue;
      const dec = s => (s.split(/[.,]/)[1] || '').length; if (same.some(a => { const k = Math.min(dec(a.raw), dec(b.raw)); return Math.abs(a.v - b.v) <= Math.pow(10, -k) * 0.51 || Math.abs(a.v - b.v) <= Math.pow(10, -k) && k > 0 && dec(a.raw) !== dec(b.raw); })) continue; done.add(b.key + b.day); bad.push([same[0], b]); }
    for (const [a, b] of bad) c.add('LAB-02', { cls: b.implied ? 'likely' : undefined, ev: [c.lab(c.around(a.s, a.e, 160), 'результат анализа'), c.lab(c.around(b.s, b.e, 160), c.recName(b.rec))], msg: `${cap(a.name)} за ${c.T.fmtDay(a.day)}: в анализе ${a.raw}, в записи «${c.recName(b.rec)}» — ${b.raw}.` });
  });
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const GROUP = { hb: 'ОАК', wbc: 'ОАК', plt: 'ОАК', rbc: 'ОАК', ht: 'ОАК', esr: 'ОАК' };
  const OTHER = /(?<!\p{L})(?:КТГ|ЭКГ|ЭЭГ|УЗИ|УДЗ|УЗДГ|НСГ|ЭхоКГ|Эхо-КГ|КТ|МРТ|ФГДС|ФВД|рентген\p{L}*|R-гр\p{L}*|ОАМ|моч\p{L}*|копрограмм\p{L}*|ликвор\p{L}*|коагулограмм\p{L}*|осмотр\p{L}*|скрининг\p{L}*)(?!\p{L})/giu;
  function calledNormal(c, x) {
    for (const n of c.find('в\\s+(?:пределах\\s+)?(?:возрастн\\p{L}*\\s+)?норм\\p{L}*|без\\s+(?:патолог|отклонен|особенност|изменен)\\p{L}*|(?:показател\\p{L}*\\s+)?нормальн\\p{L}*|қалыпты\\p{L}*|норма(?!\\p{L})')) {
      const r = c.M.recAt(n.s); if (!r || r.type === 'labs' || (r.day && x.day && r.day < x.day)) continue;
      const [a, b] = c.T.clauseBounds(c.text, n.s, n.e), q = c.text.slice(a, b), pre = c.text.slice(a, n.s); if (/(?:не\s+в\s+норм|кроме|за\s+исключ|кож|стул|физиологическ|температур|мочеиспуск|АД(?!\p{L})|тон\p{L}*\s+серд)/iu.test(q)) continue;
      const grp = GROUP[x.key] === 'ОАК' ? /ОАК|общ\p{L}*\s+анализ\p{L}*\s+крови|анализ\p{L}*\s+крови|ЖҚА/iu : /БАК|биохим|б\/х/iu, any = /(?:анализ|лаборатор|талдау|зертхан)\p{L}*/iu;
      const own1 = new RegExp(T0(c, x.key), 'iu'); if (!(!new RegExp('^нормальн\\p{L}*\\s+(?!' + T0(c, x.key) + '|анализ|показат|результ|значен|уров)\\p{L}{4,}', 'iu').test(c.text.slice(n.s, n.e + 40)) && own1.test(pre) || grp.test(pre) || (any.test(pre) && !/ОАК|ОАМ|БАК|биохим|моч|б\/х|кров/iu.test(pre)))) continue;
      // «Гемоглобин 98, КТГ без отклонений»: слово «без отклонений» относится к ближайшему исследованию
      const names = [...pre.matchAll(OTHER)], lastOther = names.pop(); if (lastOther && ![...pre.slice(lastOther.index).matchAll(new RegExp(T0(c, x.key) + '|ОАК|БАК|анализ', 'giu'))].length) continue;
      const ds = c.M.datesIn(a, b).filter(d => d.day); if (ds.length && x.day && !ds.some(d => d.day === x.day)) continue; return n; }
    return null;
  }
  const T0 = (c, key) => '(?<!\\p{L})(?:' + c.D.LABS.find(q => q.key === key).re + ')(?!\\p{L})';
  reg('LAB-03', c => {
    c._lab03 = new Set(); const l = labs(c).filter(x => x.out && x.src && !(c.newborn && c.M.isMother(x.s))), by = new Map();
    for (const x of l) { const n = calledNormal(c, x); if (n) { if (!by.has(n.s)) by.set(n.s, { n, l: [] }); by.get(n.s).l.push(x); c._lab03.add(x); } }
    const u = urineHigh(c), un = u && c.find('(?:ОАМ|анализ\\p{L}*\\s+мочи)[^.\\n]{0,40}(?:в\\s+норме|без\\s+(?:патолог|отклонен|особенност)|нормальн)\\p{L}*').find(x => x.s > u.e && !c.T.negated(c.text, x.s, x.e));
    if (un) c.add('LAB-03', { ev: [c.lab(c.around(un.s, un.e, 180), 'заключение'), c.lab(c.ev(u.s, u.e), 'результат')], msg: `Анализ мочи назван нормальным, но ${u.m[1].toLowerCase()} выше указанного референса.` });
    for (const { n, l: xs } of by.values()) c.add('LAB-03', { ev: [c.lab(c.around(n.s, n.e, 180), 'заключение'), ...xs.slice(0, 4).map(x => c.lab(c.ev(x.s, x.end), 'результат'))], msg: `Анализ назван нормальным, но вне указанного в документе референса: ${xs.map(x => `${x.name} ${x.raw}${x.ref ? ` (${String(x.ref[0]).replace('.', ',')}–${String(x.ref[1]).replace('.', ',')})` : ''}`).slice(0, 4).join(', ')}.` });
  });
  // Лейкоциты и эритроциты мочи: диапазон выше референса, а врач называет анализ мочи нормальным
  const urineHigh = c => { for (const m of c.T.all(/(лейкоцит\p{L}*|эритроцит\p{L}*)\s*[:–-]?\s*(\d{1,3})\s*(?:[-–—]\s*(\d{1,3})\s*)?в\s+п(?:\/|оле)\s*зр\p{L}*\.?\s*\(\s*(?:\d{1,2}\s*[-–—]|до|<)\s*(\d{1,2})\s*\)/giu, c.text)) if (+m[2] > +m[4]) return { s: m.index, e: m.index + m[0].length, m }; return null; };
  const SYN = { hb: 'анеми|қаназд', wbc: 'лейкоцитоз|лейкоц|лейкопен', plt: 'тромбоцит', crp: 'СРБ|воспал|маркер|С-реакт|острофаз|қабыну', glu: 'гликем|глюкоз|сахар', bil: 'билируб|желтух|сарғаю', cre: 'креатин|почеч', ure: 'мочевин|почеч|азотем', k: 'кали(?:й|ем)|К\\+|электролит', na: 'натри|электролит', ca: 'кальц|электролит', lac: 'лактат|ацидоз', alt: 'АЛТ|трансаминаз|цитолиз|печен', ast: 'АСТ|трансаминаз|цитолиз|печен', esr: 'СОЭ|воспал', rbc: 'эритроц|анеми', ht: 'гематокр|анеми', pct: 'прокальц|ПКТ|воспал|сепсис', fib: 'фибриноген|коагул', inr: 'МНО|коагул|гипокоаг', tp: 'белок|белк|протеин', troponin: 'тропонин|инфаркт' };
  reg('LAB-04', c => {
    const l = labs(c).filter(x => x.out && x.src && !(x.ref && (x.v < x.ref[0] ? x.ref[0] - x.v : x.v - x.ref[1]) <= 0.03 * (x.v < x.ref[0] ? x.ref[0] : x.ref[1])) && !(c._lab03 && c._lab03.has(x)) && !(c.newborn && c.M.isMother(x.s))), bad = [], seen = new Set();
    for (const x of l) { if (seen.has(x.key)) continue; const own1 = c.D.LABS.find(q => q.key === x.key).re, re = '(?:' + (SYN[x.key] || own1) + '|(?:' + own1 + ')(?!\\p{L})[^.;\\n]{0,45}(?:сниж|повыш|норм|→|↑|↓|динамик|төмен|жоғар|қалып)\\p{L}*)'; if (!c.R.some(r => ['diary', 'head', 'cons', 'consult', 'just', 'epi', 'stageEpi', 'deathEpi', 'pretransf', 'preop'].includes(r.type) && [...c.find(re, r.start, r.end), ...(r.type === 'epi' ? [] : c.find('(?:' + own1 + ')(?!\\p{L})\\s*[:–-]?\\s*' + x.raw.replace(/[.,]/, '[.,]') + '(?![.,]?\\d)[^.\\n]{0,60}\\p{L}{6,}', r.start, r.end))].some(q => q.s < c.M.lineStart(x.s) || q.s > c.M.lineEnd(x.s))) && !c.has('интерпретац\\p{L}*\\s+(?:анализ|результат)')) { seen.add(x.key); bad.push(x); } }
    if (bad.length) c.add('LAB-04', { ev: bad.slice(0, 5).map(x => c.ev(x.s, x.end)), msg: `Вне указанного референса и без комментария врача: ${bad.slice(0, 5).map(x => `${x.name} ${x.raw}`).join(', ')}.` });
  });

  reg('FMT-01', c => {
    const ev = [], { text, M } = c;
    for (const x of c.T.all(/_{3,}|\[\s*указать[^\]\n]*\]|\[\s*(?:дата|ФИО|значение|диагноз)?\s*\.{3}\s*\]|нужное\s+(?:подчеркнуть|выбрать)|керектісінің\s+астын\s+сыз\p{L}*|(?<![\p{L}\d]|\d,\s?)[ХXхx]{3,}(?![\p{L}\d])|\{\{[^}\n]*\}\}|<\s*указать[^>\n]*>|\.{6,}|…{3,}/giu, text)) {
      const s = x.index, e = s + x[0].length, ls = M.lineStart(s), le = M.lineEnd(e), line = text.slice(ls, le);
      if (!line.replace(/[_\s.…=\-–—]/g, '')) continue; if (/(?:подпис\p{L}*|қолы|м\.?\s?п\.?|ЭЦП|печать)[\s:]*_*$/iu.test(text.slice(ls, s)) || /^\s*\/?\s*(?:\(?подпись|\p{Lu}\p{Ll}+\s+\p{Lu}\.)/u.test(text.slice(e, le))) continue;
      if (ev.some(y => y.start <= s && y.end >= e)) continue; ev.push(c.around(s, e, 140));
    }
    for (const x of c.find('(?:диагноз(?:\\s+(?:клинический|заключительный|основной))?|(?:клинический|заключительный)\\s+диагноз|жалобы|объективно|рекомендации|дата\\s+(?:выписки|поступления|рождения)|группа\\s+крови|масса\\s+тела(?:\\s+при\\s+рождении)?|код\\s+МКБ(?:-10)?|аллергоанамнез|исход)\\s*:')) {
      const le = M.lineEnd(x.e); if (text.slice(x.e, le).trim() || (x.s > 0 && !/[\n.;|]\s*$/.test(text.slice(Math.max(0, x.s - 3), x.s)))) continue;
      const nx = text.slice(le + 1, M.lineEnd(le + 1)); if (nx.trim() && !/^[\s\p{L}/(). -]{3,40}:/u.test(nx) && !/^\p{Lu}{4,}/u.test(nx.trim())) continue; if (nx.trim() && /^\s*(?:основн|осложн|сопутств|негізгі|ЧСС|общее|состояние|1)/iu.test(nx)) continue;
      ev.push(c.ev(x.s, x.e)); }
    if (ev.length) c.add('FMT-01', { ev: ev.sort((a, b) => a.start - b.start).slice(0, 8), msg: ev.length === 1 ? 'Осталось незаполненное поле.' : `Незаполненных полей: ${ev.length}.` });
  });
}));
