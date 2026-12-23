/* Антидефект — правила: противоречия (CON), диагнозы и МКБ-10 (DX), числа и единицы (VAL), расхождение с вскрытием (KIL-04). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./engine.js'));
  else factory(root.DefectEngine);
}(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const reg = E.register;
  const TWINS = 'двойн\\p{L}*|близнец\\p{L}*|тройн\\p{L}*|(?:перв|втор)\\p{L}*\\s+(?:ребенок|реб[её]нок|плод|новорожд\\p{L}*)\\s+из|егіз\\p{L}*';
  const uniqBy = (l, k) => { const s = new Map(); for (const x of l) if (!s.has(k(x))) s.set(k(x), x); return [...s.values()]; };

  // ── Масса, срок, пол, Апгар ──────────────────────────────────────────────────
  const BW = '(?:масс\\p{L}*(?:\\s+тела)?|вес|m)\\s*(?:реб[её]нка\\s*)?(?:при\\s+рожд(?:ении|\\.))|(?:туған(?:дағы|\\s+кездегі)|туылғандағы)\\s+(?:дене\\s+)?(?:салмағы|массасы)|(?:родил\\p{L}*|извлеч[её]н\\p{L}*)[^.\\n]{0,90}?(?:масс\\p{L}*(?:\\s+тела)?|вес\\p{L}*)|(?:дене\\s+)?салмағы\\s+туған\\p{L}*';
  function birthWeights(c) {
    const out = [];
    for (const x of c.find(BW)) {
      const m = /^[^\d\n]{0,24}?(\d{3,4}|\d\s\d{3}|\d[.,]\d{1,3})\s*(кг|г(?:р|рамм\p{L}*)?(?!\p{L}))?/iu.exec(c.text.slice(x.e, x.e + 50)); if (!m) continue;
      let v = c.T.num(m[1]); const kg = (m[2] || '').toLowerCase() === 'кг' || v < 10; if (kg) v *= 1000; if (v < 300 || v > 7000) continue;
      out.push({ s: x.s, e: x.e + m[0].length, g: Math.round(v), tol: kg ? (/[.,]\d{3}/.test(m[1]) ? 1 : /[.,]\d{2}/.test(m[1]) ? 6 : 51) : 1 });
    }
    return out;
  }
  E.birthWeights = birthWeights;
  reg('CON-01', c => {
    if (!c.neonatal || c.has(TWINS)) return; const l = birthWeights(c); if (l.length < 2) return;
    const a = l[0], bad = l.filter(x => Math.abs(x.g - a.g) > Math.max(a.tol, x.tol)); if (!bad.length) return;
    const u = uniqBy([a, ...bad], x => x.g);
    c.add('CON-01', { ev: u.slice(0, 4).map(x => c.around(x.s, x.e, 160)), msg: `Масса при рождении указана по-разному: ${u.map(x => x.g + ' г').join(' и ')}.` });
  });
  reg('CON-02', c => {
    if (!c.neonatal || c.has(TWINS)) return; const l = [];
    for (const x of c.find('(?:срок\\p{L}*|гестацион\\p{L}*|гестаци\\p{L}*|ГВ|недонош\\p{L}*|(?<!\\p{L})род(?:ы|ов|ах)(?!\\p{L})|родил\\p{L}*|гестациялық|жүктіліктің|шала\\s+туыл\\p{L}*)[^.\\n\\d]{0,60}?(?<![\\p{L}\\d.,])(\\d{2})(?![.,]\\d)\\s*(?:(?:\\+|нед\\p{L}*\\.?\\s*(?:и|\\+)?\\s*|апта\\p{L}*\\s*)\\s*(\\d)(?=\\s*(?:дн|день|күн|нед|апта|[),.;\\s]))|нед\\p{L}*|апта\\p{L}*|(?=\\s*[,;.\\n)]))')) {
      const w = +x.m[1]; if (w < 22 || w > 43) continue;
      const near = c.text.slice(Math.max(c.M.lineStart(x.s), x.s - 50), x.e + 12);
      if (/(?:ИМТ|возраст|лет|жас)[^\d]{0,12}$/iu.test(c.text.slice(x.s, x.s + x.m[0].search(/\d/)))) continue; if (/(?:ПМВ|ПКВ|постменстр|постконцепт|скорр|уч[её]т|УЗИ|скрининг|перенес|ОРВИ|госпитализ|угроз|лечен|кесарев\p{L}*\s+в\s+20|первые\s+роды|предыдущ|I\s+берем|1-я\s+берем)/iu.test(near) || /^\s*(?:г|см|мм|°|балл|мин|лет)/iu.test(c.text.slice(x.e, x.e + 5))) continue;
      const f = c.M.fieldAt(x.s), pre = c.text.slice(Math.max(0, x.s - 90), x.s);
      if (/(?:в\s+сроке|на\s+сроке|с)\s*$/iu.test(pre) && f && f.name === 'mother' && !/род/iu.test(x.m[0])) continue;
      l.push({ s: x.s, e: x.e, w });
    }
    const u = uniqBy(l, x => x.w); if (u.length < 2) return;
    c.add('CON-02', { ev: u.slice(0, 4).map(x => c.around(x.s, x.e, 160)), msg: `Срок гестации указан по-разному: ${u.map(x => x.w + ' нед').join(' и ')}.` });
  });
  reg('CON-03', c => {
    if (c.has(TWINS)) return; const l = [];
    for (const x of c.find('пол\\s*[:–—|-]?\\s*(мужск\\p{L}*|женск\\p{L}*|муж|жен|м|ж)(?!\\p{L})|(?:жынысы|жыныс)\\s*[:–—|-]?\\s*(ер|ұл|әйел|қыз)\\p{L}*|(?:родил\\p{L}*|извлеч[её]н\\p{L}*)[^.\\n]{0,50}?(мальчик|девочк|мужского|женского)\\p{L}*|(?:новорожд[её]нн\\p{L}*|реб[её]нок|пациент|больной|нәресте)\\s*[,–—-]?\\s*(мальчик|девочка|ұл|қыз)|(мальчик|девочка)(?=\\s*[,.:;]|\\s+(?:в\\s+возрасте|\\d|поступ|родил|переведен|осмотрен|активн|вял))|(пациентка|больная)(?!\\p{L})|(?<!\\p{L})(қыз|ұл)(?=\\s+бала)')) {
      const w = (x.m[1] || x.m[2] || x.m[3] || x.m[4] || x.m[5] || x.m[6] || x.m[7] || '').toLowerCase(), direct = x.m[1] || x.m[2] || x.m[3];
      if (x.m[6] && c.newborn) continue; if ((x.m[3] || x.m[5] || x.m[7]) && !c.newborn && !c.child) continue; if (!direct && (c.M.isMother(x.s) || ['mother', 'morbi', 'vitae'].includes((c.M.fieldAt(x.s) || {}).name))) continue;
      if ((x.m[1] || x.m[2]) && c.M.isMother(x.s) && !/жын|пол/iu.test(c.text.slice(c.M.lineStart(x.s), x.s + 4).trim().slice(0, 4))) continue;
      l.push({ s: x.s, e: x.e, male: /^(?:м|ер|ұл)/iu.test(w) });
    }
    const u = uniqBy(l, x => x.male); if (u.length < 2) return;
    c.add('CON-03', { ev: u.map(x => c.around(x.s, x.e, 160)), msg: 'В карте указан и мужской, и женский пол. Проверьте, не попал ли сюда текст другого пациента.' });
  });
  reg('CON-04', c => {
    if (!c.neonatal || c.has(TWINS)) return; const l = [];
    for (const x of c.find('апгар\\p{L}*|apgar')) {
      const t = c.text.slice(x.e, Math.min(c.text.length, x.e + 130)).split(/\n\s*\n|(?:масс|рост|вес|окружн|ОГ)/iu)[0];
      const p = /(?<![\d.,])(\d{1,2})\s*(?:балл\p{L}*)?\s*[/–—-]\s*(\d{1,2})(?!\s*[-–]?\s*(?:й|я|ой)?\s*мин)(?:\s*[/–—-]\s*(\d{1,2}))?(?![\d.,]\d|:)/iu.exec(t);
      const m1 = /(?:(?<!\d)1|перв\p{L}*)\s*(?:[-–]?\s*(?:й|я|ой|ші|м))?\s*мин\p{L}*\s*[-–—:]*\s*(\d{1,2})(?!\s*[-–]?\s*(?:й\s+)?мин)/iu.exec(t), m5 = /(?:(?<!\d)5|пят\p{L}*)\s*(?:[-–]?\s*(?:й|я|ой|ші|м))?\s*мин\p{L}*\s*[-–—:]*\s*(\d{1,2})(?!\s*[-–]?\s*(?:й\s+)?мин)/iu.exec(t);
      const r1 = /(\d{1,2})\s*(?:б\p{L}*\.?)?\s*(?:на|в)?\s*(?:конце\s+)?(?:1|перв\p{L}*)\s*(?:[-–]?\s*(?:й|ой))?\s*мин/iu.exec(t), r5 = /(\d{1,2})\s*(?:б\p{L}*\.?)?\s*(?:на|в)?\s*(?:конце\s+)?(?:5|пят\p{L}*)\s*(?:[-–]?\s*(?:й|ой))?\s*мин/iu.exec(t);
      let v = null, e = x.e;
      if (r1 && r5 && +r1[1] <= 10 && r1.index < r5.index) { v = [+r1[1], +r5[1]]; e += r5.index + r5[0].length; }
      else if (m1 && m5 && m1.index < m5.index) { v = [+m1[1], +m5[1]]; e += m5.index + m5[0].length; }
      else if (p && !/^\s*[-–]?\s*(?:й|я)/u.test(t.slice(p.index + p[1].length))) { v = [+p[1], +p[2]]; e += p.index + p[0].length; }
      if (v && v.every(n => n <= 10)) l.push({ s: x.s, e, v });
    }
    const u = uniqBy(l, x => x.v.join('/')); if (u.length < 2) return;
    c.add('CON-04', { ev: u.slice(0, 4).map(x => c.around(x.s, x.e, 180)), msg: `Оценка по Апгар указана по-разному: ${u.map(x => x.v.join('/')).join(' и ')}.` });
  });

  // ── Группа крови ─────────────────────────────────────────────────────────────
  const ROM = { I: 1, II: 2, III: 3, IV: 4, 1: 1, 2: 2, 3: 3, 4: 4 }, LET = s => ({ O: 1, 0: 1, A: 2, B: 3, AB: 4 }[s.toUpperCase().replace(/О/g, 'O').replace(/А/g, 'A').replace(/В/g, 'B')] || 0);
  function bloodGroups(c) {
    const out = [];
    for (const x of c.find('(?:групп\\p{L}*\\s+(?:и\\s+\\p{L}+\\s+)?крови|реципиент\\p{L}*(?=\\s*[:–-]?\\s*[0OОAАBВ]{1,2}\\s*\\(I)|гр\\.?\\s*кр(?:ови|\\.)|қан(?:ының)?\\s+тоб\\p{L}*|кровь\\s+(?=[0OАAОBВI]))')) {
      const t = c.text.slice(x.e, Math.min(c.text.length, x.e + 90)).split(/[\n;]/)[0];
      for (const m of c.T.all(/(?<![\p{L}\d])(?:([0OОAАBВ]{1,2})\s*\(?\s*(IV|I{1,3}|[1-4])\s*\)?|(IV|I{1,3})\s*\(?\s*([0OОAАBВ]{1,2})?\s*\)?)(?![\p{L}\d])[\s,.:;–-]*(?:(?:Rh|резус\p{L}*(?:[\s-]*(?:фактор|принадлежност\p{L}*))?|рез\.)[\s:–(-]*)?(?:\(?\s*(\+|положит\p{L}*|пол\.|оң|отриц\p{L}*|отр\.|теріс|−|–|-)(?=\s*[\s),.;]|$))?/giu, t)) {
        const g = m[2] ? ROM[m[2].toUpperCase()] : ROM[m[3].toUpperCase()], l = LET(m[1] || m[4] || ''); if (l && g && l !== g) continue;
        const rh = m[5] ? (/^(?:\+|пол|оң)/iu.test(m[5]) ? '+' : '-') : null, s = x.s, e = x.e + m.index + m[0].trimEnd().length;
        const pre = c.text.slice(Math.max(c.M.lineStart(x.s), x.s - 80), x.e + m.index); let who = 'пациент', at = -1;
        for (const [k, re] of [['мать', /мат(?:ь|ери|еринск\p{L}*)|(?<!\p{L})ана(?:сы|ның|сының)\p{L}*|роженниц\p{L}*/giu], ['отец', /отец|отца|әке\p{L}*/giu], ['донор', /донор\p{L}*|компонент\p{L}*|контейнер\p{L}*|доз[аы]\s|среды|эритроцитарн\p{L}*|взвес\p{L}*|СЗП|плазм\p{L}*|тромбо(?:концентрат|взвес|масс|цитн)\p{L}*/giu], ['пациент', /реб[её]н\p{L}*|новорожд\p{L}*|пациент\p{L}*|реципиент\p{L}*|больн\p{L}*|нәресте\p{L}*|бала\p{L}*|науқас\p{L}*/giu]]) for (const q of c.T.all(re, pre)) if (q.index > at) { at = q.index; who = k; }
        if (at < 0 && c.M.isMother(x.s)) who = c.newborn ? 'мать' : 'пациент';
        out.push({ s, e, g, rh, who }); break;
      }
    }
    return out;
  }
  reg('CON-05', c => {
    if (c.has(TWINS)) return; const NAMES = ['', '0(I)', 'A(II)', 'B(III)', 'AB(IV)'], show = x => NAMES[x.g] + (x.rh ? ' Rh' + (x.rh === '+' ? '+' : '−') : '');
    for (const who of ['пациент', 'мать']) {
      if (who === 'мать' && !c.newborn) continue;
      const l = bloodGroups(c).filter(x => x.who === who); if (l.length < 2) continue;
      const a = l[0], b = l.find(x => x.g !== a.g || (x.rh && a.rh && x.rh !== a.rh)) || l.find((x, i) => l.some((y, j) => j > i && y.rh && x.rh && y.rh !== x.rh)); if (!b) continue;
      const a2 = b.g !== a.g || (b.rh && a.rh && b.rh !== a.rh) ? a : l.find(y => y.rh && b.rh && y.rh !== b.rh);
      c.add('CON-05', { ev: [c.around(a2.s, a2.e, 160), c.around(b.s, b.e, 160)], msg: `Группа крови ${who === 'мать' ? 'матери' : 'пациента'} указана по-разному: ${show(a2)} и ${show(b)}.` }); return;
    }
  });

  // ── Копирование дневников, состояние, дыхание ────────────────────────────────
  reg('CON-06', c => {
    const l = c.recs('diary').filter(r => r.day).map(r => { const body = c.text.slice(r.headEnd, r.end).replace(/(?:врач|дәрігер|подпись|қолы)\p{L}*[^\n]*$/iu, '').replace(/\d+\s*-?\s*(?:е|й|ші|шы)?\s*(?:сут\p{L}*|день|тәулік\p{L}*)(?:\s+жизни)?/giu, ''); const w = body.toLowerCase().replace(/ё/g, 'е').match(/[\p{L}]+|\d+(?:[.,]\d+)?(?:\/\d+)?/gu) || []; return { r, body: body.trim(), w, nums: w.filter(x => /^\d/.test(x)).join(' ') }; }).filter(x => x.body.length >= 60);
    const used = new Set();
    for (let i = 0; i < l.length; i++) { if (used.has(i)) continue; const g = [l[i]];
      for (let j = i + 1; j < l.length; j++) { if (used.has(j) || l[j].nums !== l[i].nums || l[j].r.day === l[i].r.day) continue;
        const a = new Set(l[i].w), b = new Set(l[j].w); let k = 0; for (const x of a) if (b.has(x)) k++; if (k / (a.size + b.size - k) >= 0.93) { g.push(l[j]); used.add(j); } }
      if (g.length > 1) c.add('CON-06', { ev: g.slice(0, 5).map(x => c.ev(x.r.start, Math.min(x.r.end, x.r.start + 260))), msg: `Записи за ${[...new Set(g.map(x => c.T.fmtDay(x.r.day)))].join(', ')} совпадают дословно${g[0].nums ? ' вместе со всеми показателями' : ''}.`, severity: g.length > 2 ? 'high' : 'medium' });
    }
  });
  const VENT = '(?:на|продолжает\\p{L}*|проводится|получает)\\s+ИВЛ|(?:ИВЛ|ӨЖЖ|ӨЖЖЖ)\\s+(?:в\\s+режиме|с\\s+параметр|продолж|режим|парам|жалғас)\\p{L}*|интубирован\\p{L}*|дышит\\s+с\\s+аппарат\\p{L}*|аппаратн\\p{L}*\\s+дыхани\\p{L}*|(?:ӨЖЖ|ИВЛ)(?:-?\\s?(?:да|де|дағы))';
  const SELF = 'дыхани\\p{L}*\\s+(?:самостоятельн|спонтанн|адекватн\\p{L}*\\s+самостоятельн)\\p{L}*|(?:дышит\\s+)самостоятельно|самостоятельн\\p{L}*\\s+дыхани\\p{L}*|без\\s+(?:дополнительн\\p{L}*\\s+)?(?:кислородн|респираторн|дыхательн)\\p{L}*\\s+(?:поддержк|дотац)\\p{L}*|(?:өздігінен|өз\\s+бетінше)\\s+(?:тыныс|дем)\\p{L}*|тыныс\\p{L}*\\s+(?:өздігінен|өз\\s+бетінше)';
  reg('CON-08', c => {
    // Почасовые строки внутри одной записи («04-20 …», «07:10 …») сравниваются по отдельности
    const parts = r => { const out = []; let s = r.start; for (const m of c.text.slice(r.start, r.end).matchAll(/\n(?=\s*\d{1,2}\s?[:.-]\s?\d{2}(?![\d.]))/gu)) { const p = r.start + m.index + 1; out.push({ ...r, start: s, end: p }); s = p; } out.push({ ...r, start: s, end: r.end }); return out; };
    for (const r of c.recs('diary', 'head', 'adm', 'cons', 'consult', 'stageEpi').flatMap(parts)) {
      const v = c.find(VENT, r.start, r.end).find(x => !c.T.negated(c.text, x.s, x.e)), s = c.find(SELF, r.start, r.end).find(x => !c.T.negated(c.text, x.s, x.e)); if (!v || !s) continue;
      const t = c.text.slice(r.start, r.end).replace(/эффективн\p{L}*/iu, ' ');
      if (/(?:экстуб|переведен|перев[её]л|снят|отлуч|попытк|единичн|собственн|эпизод|синхрониз|после\s+ИВЛ|с\s+ИВЛ|ранее|до\s+\d|в\s+течение\s+\d|интубац\p{L}*\s+в|в\s+\d{1,2}[:.]\d{2}\s+(?:интуб|переве|экстуб)|тест|восстанов|нерегулярн|неэффективн|слаб|поверхностн|отсутств\p{L}*\s+самост|экстубация|ажыратыл)/iu.test(t)) continue;
      c.add('CON-08', { ev: [c.around(v.s, v.e, 160), c.around(s.s, s.e, 160)], msg: `В одной записи (${c.recName(r)}) указана и ИВЛ, и самостоятельное дыхание без поддержки.` });
    }
  });
  reg('CON-07', c => {
    for (const r of c.recs('diary', 'head', 'adm', 'cons', 'consult')) {
      const st = E.states(c, r), a = st.find(x => x.k === 1), b = st.find(x => x.k === 3); if (!a || !b) continue;
      const mid = c.text.slice(Math.min(a.s, b.s), Math.max(a.e, b.e)); if (/(?:с\s+улучш|с\s+ухудш|динамик|вечер|утр|к\s+\d|в\s+\d{1,2}[:.]\d{2}|после|затем|улучшил|ухудшил|на\s+фоне|стало|стал)/iu.test(mid)) continue;
      c.add('CON-07', { ev: [c.around(a.s, a.e, 160), c.around(b.s, b.e, 160)], msg: `В записи (${c.recName(r)}) состояние названо и тяжёлым, и удовлетворительным.` });
    }
    const er = E.epiRange(c); if (!er || !c.F.dis || c.lethal) return; const t = c.text.slice(er[0], er[1]);
    if (/(?:перевод|переведен|направлен\p{L}*\s+(?:в|на)\s+(?:стационар|отделени|другую)|отказ|под\s+расписк|самовольн|паллиатив|хоспис|ауыстыр)/iu.test(t)) return;
    const m = /(?:при\s+выписке|на\s+момент\s+выписки|выписан\p{L}*|выписыва\p{L}*|шығарыл\p{L}*)[^.\n]{0,60}(?:состояни|жағдай)\p{L}*[^.\n]{0,25}?(крайне\s+тяж[её]л\p{L}*|тяж[её]л\p{L}*|(?<!орташа\s)ауыр(?!л))|(?:состояни|жағдай)\p{L}*\s+(?:при\s+выписке|на\s+момент\s+выписки|шыққанда\p{L}*)[^.\n]{0,20}?(крайне\s+тяж[её]л\p{L}*|тяж[её]л\p{L}*|(?<!орташа\s)ауыр(?!л))/iu.exec(t);
    if (m && !/средн/iu.test(m[0])) c.add('CON-07', { ev: [c.around(er[0] + m.index, er[0] + m.index + m[0].length, 180)], msg: 'По эпикризу пациент выписан при тяжёлом состоянии, перевод или отказ от лечения не указаны.' });
  });
  reg('CON-09', c => {
    const find = (src, val) => c.find(src).map(x => ({ s: x.s, e: x.e, v: x.m[val].replace(/[\s.]+$/, '') })).filter(x => !c.M.isMother(x.s));
    const iin = uniqBy(find('(?:ИИН|ЖСН)\\s*(?:пациента|реб[её]нка)?\\s*[:№–-]?\\s*(\\d{12})(?!\\d)', 1), x => x.v);
    const nums = uniqBy(find('(?:(?:медицинск\\p{L}*|стационарн\\p{L}*)\\s+карт\\p{L}*[^\\n№]{0,45}|карт\\p{L}*\\s+(?:стационарн\\p{L}*\\s+)?(?:больн\\p{L}*|пациент\\p{L}*)\\s*|истори\\p{L}*\\s+болезни[^\\n№]{0,25}|ИБ\\s*|и\\/б\\s*|(?:медициналық\\s+)?карта\\p{L}*\\s*)№\\s*([\\p{L}\\d][\\p{L}\\d/-]*)', 1), x => x.v.toLowerCase());
    if (iin.length > 1) c.add('CON-09', { ev: iin.slice(0, 3).map(x => c.around(x.s, x.e, 160)), msg: 'В документе указаны разные ИИН пациента. Возможно, вставлена запись другого пациента.' });
    if (nums.length > 1) c.add('CON-09', { ev: nums.slice(0, 3).map(x => c.around(x.s, x.e, 160)), msg: `В документе разные номера медицинской карты: ${nums.slice(0, 3).map(x => x.v).join(' и ')}. Возможно, вставлена запись другого пациента.` });
  });

  // ── Диагнозы ─────────────────────────────────────────────────────────────────
  const CYR = { А: 'A', В: 'B', С: 'C', Е: 'E', Н: 'H', К: 'K', М: 'M', О: 'O', Р: 'P', Т: 'T', Х: 'X', І: 'I', Ј: 'J', Ѕ: 'S' };
  const CODE = /(?<![\p{L}\d])([A-ZАВСЕНКМОРТХІЈЅ])(\s?)(\d{2})(?:(\s?)([.,])(\s?)(\d{1,2}))?(?![\p{L}\d]|[.,]\d)/gu;
  function codes(text, s, e) {
    const out = [];
    for (const m of [...text.slice(s, e).matchAll(CODE)]) {
      const cyr = !!CYR[m[1]], L = CYR[m[1]] || m[1]; if (/^[BВ]$/.test(m[1]) && m[3] === '12' && !m[7]) continue;
      out.push({ s: s + m.index, e: s + m.index + m[0].length, raw: m[0], code: L + m[3] + (m[7] ? '.' + m[7] : ''), cat: L + m[3], bad: cyr ? 'кириллическая буква' : m[5] === ',' ? 'запятая вместо точки' : m[2] || m[4] || m[6] ? 'лишний пробел' : null });
    }
    return out;
  }
  const PARTS = /^[\s•*\-–—\d.)|]*(?:основн|осложн|сопутств|фонов|конкур|клиническ|заключит|негізгі|асқын|қосымша|қосалқы|МКБ|код|шифр|АХЖ)/iu;
  function diagnoses(c) {
    if (c._dx) return c._dx; const out = [], { text, M } = c;
    const ADJ = '(?:основн|сопутств|предв|клин|заключ|оконч|посмерт|направит|выписн|патолого-?анатомическ|патоморфологическ|судебно-медицинск|негізгі|қорытынды|клиникалық|соңғы|алдын\\s+ала|болжам)\\p{L}*\\.?';
    for (const x of c.find('(?:' + ADJ + '\\s+){0,4}(?:диагноз\\p{L}*|Ds(?!\\p{L})\\.?|Д-з)(?:\\s+(?:' + ADJ + '|при\\s+(?:поступлении|выписке)|направившей\\s+организации|приемного\\s+отделения|при[её]много\\s+\\p{L}+))*(?:\\s*\\([^)\\n]{0,60}\\))?')) {
      const le = M.lineEnd(x.e); let after = text.slice(x.e, le), p = x.e, label = text.slice(x.s, x.e);
      const sep = /^\s*[:–—\-|]+\s*(?!\d{1,4}[./-]\d)|^\s*\.\s+(?=(?:Основн|Осложн|Негізгі)\p{L}*[^\n:]{0,30}:)/u.exec(after);
      if (sep) p += sep[0].length;
      else { // «диагноз установлен 11.02.2026: …», «диагноз қойылды: …» — содержание после двоеточия; связный текст без двоеточия не разбираем
        const say = /^[\s,]*(?:\p{L}|\(|\d)(?:[^:\n;]|:(?=\d{2}(?!\d))){0,80}:(?!\d{2}(?!\d))\s*/u.exec(after), prose = /^\s*(?:\p{Ll}|,|\.|\))/u.test(after);
        if (/^\s*(?:негізде|обоснован)/iu.test(after)) continue;
        if (say && (prose || /^\s*[\d(]/.test(after))) { if (!/(?:установлен|выставлен|поставлен|сформулирован|қойылды|анықталды|от\s|\d{2}\.\d{2}|дата)/iu.test(say[0]) || /(?:врач|жалоб|анамнез)/iu.test(say[0])) continue; label += say[0]; p += say[0].length; }
        else if (prose) continue;
        else p += /^\s*/.exec(after)[0].length; }
      if (/(?:расхожд|совпад|сличен)/iu.test(text.slice(M.lineStart(x.s), x.s).slice(-60))) continue;
      // Заголовок с датой, временем и подписью без самого диагноза: диагноз — на следующей строке; у «обоснования» дальше идёт обоснование
      const only = M.datesIn(p, le).reduceRight((q, d) => q.slice(0, d.start - p) + ' ' + q.slice(d.end - p), text.slice(p, le)).replace(/\d{1,4}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}\s*(?:[:.-]|ч\.?)\s*\d{2}/gu, ' ').replace(/\p{Lu}[\p{Ll}-]+\s+\p{Lu}\.\s?(?:\p{Lu}\.)?/gu, ' ').replace(/(?<!\p{L})(?:г|ж|ч|мин|в|от|күні|время|дата|врач\p{L}*|дәрігер\p{L}*)(?!\p{L})/giu, ' ');
      const empty = !/\p{L}{2}|\d/u.test(only); if (empty && /(?:обоснов|негізде)\p{L}*\.?\s+(?:\p{L}+\.?\s+){0,2}$/iu.test(text.slice(M.lineStart(x.s), x.s))) continue;
      let e = le; if (empty || !text.slice(p, le).replace(/[_\s.]/g, '')) { p = le + 1; e = p >= text.length ? text.length : M.lineEnd(p); if (!text.slice(p, e).trim()) continue; }
      // продолжение на следующих строках: «Осложнение: …», «Сопутствующий: …», строки с кодом
      for (let k = 0; k < 8 && e + 1 < text.length; k++) { const ne = M.lineEnd(e + 1), ln = text.slice(e + 1, ne); if (!ln.trim() || !(PARTS.test(ln) || /^\s*(?:\d[.)]|[•\-–])\s*\p{L}/u.test(ln)) || /диагноз|врач|дата|объектив|план/iu.test(ln.replace(/код[^:]*диагноза/iu, ''))) break; e = ne; }
      // конец диагноза в сплошном тексте
      const stop = /(?<=[.\s])(?:Жалоб|Анамнез|Объектив|Лечени|План|Назнач|Рекоменд|Состояни|Проведен|Поступил|Получал|Обследован|Врач|Леч\.|Зав|Дата|Дәрігер|Шағым|Ем(?:і|деу)|Ұсын|Согласи|ОАК|УЗИ)\p{L}*/u.exec(text.slice(p, e)); if (stop && stop.index > 5) e = p + stop.index;
      const l = label.toLowerCase(), r = M.recAt(x.s), t = r ? r.type : '';
      let kind = /патолог|патоморф|судебно/.test(l) || t === 'pathology' ? 'path' : /предв|поступлен|направ|алдын|болжам|при[её]мн/.test(l) ? 'prelim' : /заключ|оконч|выпис|посмерт|қорыт|соңғы/.test(l) || ['epi', 'deathEpi'].includes(t) ? 'final'
        : /клинич|клиника/.test(l) || t === 'just' ? 'clinical' : ['adm', 'passport', 'newborn', 'mother'].includes(t) ? 'prelim' : 'other';
      const body = text.slice(p, e); if (!/\p{L}{3}/u.test(body) || /^\s*(?:тот\s+же|прежний|см\.|не\s+установлен|уточняется|сол)/iu.test(body)) continue;
      if (kind !== 'path' && M.isMother(x.s) && c.newborn) continue;
      const ev = c.ev(x.s, e); out.push({ kind, s: x.s, p, e, label, body, rec: r, codes: codes(text, p, e), ev });
    }
    return (c._dx = out.filter((d, i) => !out.some((q, j) => j < i && q.p === d.p)));
  }
  E.diagnoses = diagnoses;
  const first = (l, k) => l.find(d => d.kind === k) || null;
  const short = (c, d, max = 220) => c.ev(d.s, Math.min(d.e, d.s + max));
  const concepts = (c, s, e) => { const out = []; for (const q of c.D.DX) { for (const m of c.dx(q, s, e)) out.push({ q, s: m.s, e: m.e }); } return out.filter(a => !out.some(b => b !== a && b.s <= a.s && b.e >= a.e && b.e - b.s > a.e - a.s)).sort((a, b) => a.s - b.s); };
  E.concepts = concepts;

  reg('DX-01', c => {
    const l = diagnoses(c).filter(d => ['clinical', 'final'].includes(d.kind) && !d.codes.length && !/_{3,}|\[/.test(d.body) && !codes(c.text, d.e, Math.min(c.text.length, d.e + 90)).length); if (!l.length) return;
    // Код указан рядом с тем же диагнозом в другом месте карты — достаточно одного замечания «нет кода здесь» для заключительного
    const u = l.filter(d => d.kind === 'final').length ? l.filter(d => d.kind === 'final') : l; if (u[0].kind === 'clinical' && diagnoses(c).some(d => d.kind === 'final' && d.codes.length)) { c.add('DX-01', { severity: 'low', ev: u.slice(0, 3).map(d => short(c, d)), msg: 'В клиническом диагнозе не указан код МКБ-10 (в заключительном код есть).' }); return; }
    c.add('DX-01', { ev: u.slice(0, 3).map(d => short(c, d)), msg: `${u[0].kind === 'final' ? 'В заключительном' : 'В клиническом'} диагнозе не указан код МКБ-10.` });
  });
  reg('DX-02', c => {
    const l = []; for (const d of diagnoses(c)) l.push(...d.codes); for (const x of c.find('(?:МКБ(?:\\s*-?\\s*(?:10|Х|X))?|код(?:\\s+диагноза)?|шифр|АХЖ-?10)\\s*[:–-]?\\s*')) l.push(...codes(c.text, x.e, Math.min(c.text.length, x.e + 12)));
    const bad = uniqBy(l.filter(q => q.bad), q => q.s); if (!bad.length) return;
    c.add('DX-02', { ev: bad.slice(0, 6).map(q => c.around(q.s, q.e, 120)), msg: bad.map(q => `«${q.raw}» — ${q.bad}, верно ${q.code}`).slice(0, 4).join('; ') + '.', fix: 'Записать код так: ' + bad.map(q => q.code).slice(0, 6).join(', ') + '.' });
  });
  reg('DX-03', c => {
    const seen = new Set();
    for (const d of diagnoses(c)) { let from = d.p;
      for (let i = 0; i < d.codes.length; i++) {
        const q = d.codes[i], before = c.text.slice(from, q.s), nxt = i + 1 < d.codes.length ? d.codes[i + 1].s : d.e;
        let s = from, e = q.s; const cut = Math.max(before.lastIndexOf('\n'), before.lastIndexOf(';')); if (cut >= 0) s = from + cut + 1;
        const lead = c.text.slice(s, e).replace(/(?:код|МКБ|шифр|основн\p{L}*|осложнени\p{L}*|сопутств\p{L}*|диагноз\p{L}*|АХЖ)[\s:–-]*(?:10)?/giu, '');
        if (!/\p{L}{3}/u.test(lead)) { s = q.e; const af = c.text.slice(q.e, nxt), k = af.search(/[;\n]/); e = q.e + (k > 3 ? k : af.length); }
        from = q.e;
        if (/(?:от\s+матери|у\s+матери|матери\s+с)/iu.test(c.text.slice(s, e))) continue; // «синдром новорождённого от матери с диабетом»
        const cs = concepts(c, s, e); if (!cs.length) continue;
        const ok = cs.some(x => (c.newborn && x.q.neoCodes ? x.q.neoCodes : x.q.codes).some(k => q.code.startsWith(k)) || (x.q.neo && !c.newborn && !/^P/.test(q.code)));
        if (ok || seen.has(q.code)) continue; seen.add(q.code);
        const x = cs[cs.length - 1], list = c.newborn && x.q.neoCodes ? x.q.neoCodes : x.q.codes;
        c.add('DX-03', { ev: [c.ev(Math.min(x.s, q.s), Math.max(x.e, q.e))], msg: `Код ${q.code} не соответствует формулировке «${c.text.slice(x.s, x.e)}»: для неё в МКБ-10 — рубрик${list.length > 1 ? 'и' : 'а'} ${list.slice(0, 5).join(', ')}.` });
      } }
  });
  const REVISED = 'диагноз\\p{L}*[^.\\n]{0,40}(?:пересмотрен|измен[её]н|уточн[её]н|снят|дополнен|скорректирован|переформулирован)\\p{L}*|(?:пересмотр|изменени|смен|уточнени|коррекци)\\p{L}*\\s+(?:клиническ\\p{L}*\\s+)?диагноз\\p{L}*|диагноз\\p{L}*[^.\\n]{0,30}(?:қайта\\s+қара|өзгерт|нақтылан)\\p{L}*';
  reg('DX-04', c => {
    const l = diagnoses(c), a = l.filter(d => d.kind === 'clinical').pop(), b = l.find(d => d.kind === 'final' && d.rec && d.rec.type === 'epi') || first(l, 'final'); if (!a || !b || a.p === b.p || c.has(REVISED)) return;
    const A = concepts(c, a.p, a.e), B = concepts(c, b.p, b.e); let diff = false;
    if (a.codes.length && b.codes.length) { const ac = a.codes.map(x => x.cat), bc = b.codes.map(x => x.cat); diff = !bc.includes(ac[0]) && !ac.includes(bc[0]);
      if (diff && A.length && B.length && (B.some(x => x.q === A[0].q) || A.some(x => x.q === B[0].q))) diff = false; }
    else if (A.length && B.length) diff = !B.some(x => x.q === A[0].q) && !A.some(x => x.q === B[0].q);
    if (diff) c.add('DX-04', { ev: [c.lab(short(c, a), 'клинический диагноз'), c.lab(short(c, b), 'заключительный диагноз')], msg: 'Основной клинический и заключительный диагнозы относятся к разным заболеваниям, объяснение в карте не найдено.' });
  });
  reg('DX-05', c => {
    const l = diagnoses(c), fin = l.filter(d => d.kind === 'final'); if (!fin.length) return;
    const er = E.epiRange(c), de = c.recs('deathEpi')[0], tail = [...fin.map(d => [d.p, d.e]), ...(er ? [[er[0], er[1]]] : []), ...(de ? [[de.start, de.end]] : [])];
    for (const q of c.D.DX.filter(x => c.D.COMPLICATIONS.includes(x.name))) {
      const same = q.name.includes('пневмония') ? c.D.DX.filter(x => x.name.includes('пневмония')) : [q];
      if (tail.some(([s, e]) => same.some(k => c.dx(k, s, e).length)) || tail.some(([s, e]) => codes(c.text, s, e).some(k => same.some(z => z.codes.some(w => k.code.startsWith(w)))))) continue;
      const hit = c.dx(q).find(x => { const r = c.M.recAt(x.s); if (!r || !['diary', 'just', 'cons', 'head', 'consult', 'labs', 'stageEpi', 'op'].includes(r.type) || c.M.isMother(x.s) || c.T.negated(c.text, x.s, x.e) || c.T.unsure(c.text, x.s, x.e)) return false;
        const f = c.M.fieldAt(x.s); if (f && ['mother', 'vitae', 'planExam', 'planBoth', 'recom', 'allergy'].includes(f.name)) return false;
        const sent = c.text.slice(...c.T.clauseBounds(c.text, x.s, x.e)); if (/(?:дифференц|исключ|незначим|профилакт|риск|для\s+исключ|\?|картин\p{L}*\s+не|не\s+характерн|на\s+предмет|скрининг)/iu.test(sent)) return false;
        const inDx = l.some(d => d.kind !== 'prelim' && x.s >= d.p && x.s < d.e);
        return inDx || /(?:диагност|выявлен|подтвержд|установлен|развил|развити|осложнил|осложнени|признак\p{L}*\s|картин|по\s+данным|НСГ|рентген|УЗИ|ЭхоКГ|КТ|степен|ст\.|стади|справа|слева|двусторон|анықталды|дамыды|возник|присоедин|лечен\p{L}*\s+по\s+поводу|дренир)/iu.test(sent); });
      if (hit) c.add('DX-05', { ev: [c.around(hit.s, hit.e), c.lab(short(c, fin[0]), 'заключительный диагноз')], msg: `По ходу лечения описано: ${q.name}. В заключительном диагнозе и эпикризе этого нет.` });
    }
  });
  reg('DX-06', c => {
    for (const d of diagnoses(c)) { if (!['clinical', 'final'].includes(d.kind)) continue;
      const m = /\?|подозрени\p{L}*\s+на|не\s+исключ\p{L}*|под\s+вопросом|вероятн\p{L}*|предположительн\p{L}*|күдік\p{L}*/iu.exec(d.body); if (!m || /(?:исключ[её]н|снят)/iu.test(d.body.slice(m.index, m.index + 60).replace(/не\s+исключ\p{L}*/iu, ''))) continue;
      c.add('DX-06', { ev: [short(c, d)], msg: `${d.kind === 'final' ? 'Заключительный' : 'Клинический'} диагноз записан под вопросом: «${c.around(d.p + m.index, d.p + m.index + m[0].length, 90).quote.slice(0, 90)}».` }); return; }
  });
  reg('KIL-04', c => {
    const l = diagnoses(c), a = l.filter(d => d.kind === 'final').pop() || l.filter(d => d.kind === 'clinical').pop(), b = first(l, 'path');
    const said = c.find('расхождени\\p{L}*\\s+(?:клиническ\\p{L}*[^.\\n]{0,60})?диагноз\\p{L}*').find(x => { const t = c.text.slice(x.s, Math.min(c.M.lineEnd(x.e), x.e + 80)); return !/(?:нет|отсутств|не\s+(?:выяв|установ)|\bжоқ)/iu.test(t); });
    if (c.has('(?:клиническ\\p{L}*|патолого-?анатомическ\\p{L}*)[^.\\n]{0,80}диагноз\\p{L}*[^.\\n]{0,40}совпада\\p{L}*|совпадени\\p{L}*\\s+(?:клиническ\\p{L}*[^.\\n]{0,40})?диагноз\\p{L}*') && !said) return;
    if (a && b) { const A = concepts(c, a.p, a.e), B = concepts(c, b.p, b.e); let diff = false;
      if (a.codes.length && b.codes.length) { diff = a.codes[0].cat !== b.codes[0].cat && !(A.length && B.length && A[0].q === B[0].q); }
      else if (A.length && B.length) diff = A[0].q !== B[0].q;
      if (diff) { c.add('KIL-04', { ev: [c.lab(short(c, a), 'клинический'), c.lab(short(c, b), 'патологоанатомический')], msg: 'Основное заболевание в клиническом и патологоанатомическом диагнозах отличается.' }); return; } }
    if (said) c.add('KIL-04', { ev: [c.around(said.s, said.e)], msg: 'В протоколе указано расхождение клинического и патологоанатомического диагнозов.' });
  });

  // ── Числа и единицы ──────────────────────────────────────────────────────────
  const GAP = '[^\\d\\n;.,]{0,14}?';
  const LIM = [
    ['SpO₂', '(?:SpO2|SpO₂|Sp02|SaO2|SatO2|сатураци\\p{L}*|ЅрО2|SрO2)' + GAP + '(\\d{1,4}(?:[.,]\\d+)?)(?!\\s*[-–]\\s*\\d)', v => v > 100, v => `${v} % — больше 100 %`],
    ['FiO₂', '(?:FiO2|FiO₂|Fi02|ФиО2|фио2)' + GAP + '(\\d{1,4}(?:[.,]\\d+)?)', v => v > 100 || (v < 0.21 && v > 0) || (v > 1 && v < 21), v => `${v}: доля кислорода бывает от 0,21 до 1,0 (21–100 %)`],
    ['pH', '(?:pH|рН|рH|pН)(?!\\s*моч)' + GAP + '(\\d{1,4}(?:[.,]\\d+)?)', (v, c, x) => c.text.slice(x.s, x.s + 2) !== 'РН' && !/моч|желуд|влагал|кал/iu.test(c.text.slice(Math.max(0, x.s - 70), x.e + 20)) && (v < 6.3 || v > 8.2), v => `${v}: pH крови не выходит за пределы 6,3–8,2`],
    ['Температура', '(?:температур\\p{L}*(?:\\s+тела)?|дене\\s+(?:қызуы|температурасы)|(?<![\\p{L}\\d])[tTТт](?:\\s*тела)?\\s*[°º:=–-]|(?<![\\p{L}\\d])[TТ](?=\\s+\\d{2}[.,]\\d))' + GAP + '(\\d{2,3}(?:[.,]\\d+)?)(?=\\s*(?:°|º|С|C|град|,|;|\\.|\\s|$))', (v, c, x) => !/кювез|воздух|раствор|хран|в\s+палат|инкубат|холод/iu.test(c.text.slice(Math.max(0, x.s - 40), x.e + 10)) && (v < 24 || v > 43.5), v => `${v} °С`],
    ['ЧСС', '(?:ЧСС|пульс|PS|HR|ЖСЖ|ЖЖЖ)' + GAP + '(\\d{1,4})(?!\\d|[.,/]\\d)(?!\\s*(?:сек|%|раз\\s+в\\s+день))', (v, c, x) => (v > 320 || (v < 20 && v > 0)) && !/реанимац|СЛР|асистол|брадикард/iu.test(c.text.slice(Math.max(0, x.s - 80), x.e + 60)), v => `${v} в минуту`],
    ['ЧДД', '(?:ЧДД|ЧД|ТАЖ|ТЖ)(?!\\p{L})' + GAP + '(\\d{1,4})(?!\\d|[.,/]\\d)', v => v > 150 || (v < 4 && v > 0), v => `${v} в минуту`],
    ['PEEP', '(?:PEEP|РЕЕР|ПДКВ|PEЕP)' + GAP + '(\\d{1,3}(?:[.,]\\d+)?)', v => v > 25, v => `${v} см вод. ст. — похоже на потерянный десятичный знак`],
    ['PIP', '(?:PIP|РIP)(?!\\p{L})' + GAP + '(\\d{1,3}(?:[.,]\\d+)?)', v => v > 60, v => `${v} см вод. ст.`],
    ['Апгар', '(?:апгар\\p{L}*)[^\\d\\n]{0,24}?(\\d{1,2})\\s*[/–-]\\s*\\d{1,2}(?!\\s*[-–]?\\s*(?:й\\s+)?мин)', v => v > 10, v => `${v} баллов — шкала от 0 до 10`],
  ];
  reg('VAL-01', c => {
    const hits = [];
    for (const [name, src, bad, say] of LIM) for (const x of c.find(src)) { const v = c.T.num(x.m[1]); if (bad(v, c, x)) hits.push({ s: x.s, e: x.e, t: `${name} ${say(String(v).replace('.', ','))}` }); }
    for (const x of c.find('(?:АД|АҚ|ҚҚ|қан\\s+қысымы|артериальн\\p{L}*\\s+давлени\\p{L}*)[^\\d\\n;]{0,16}?(\\d{2,3})\\s*[/\\\\]\\s*(\\d{2,3})')) { const a = +x.m[1], b = +x.m[2]; if (b >= a) hits.push({ s: x.s, e: x.e, t: `АД ${a}/${b}: диастолическое не может быть выше систолического` }); else if (a > 320) hits.push({ s: x.s, e: x.e, t: `АД ${a}/${b}` }); }
    for (const h of hits.slice(0, 12)) c.add('VAL-01', { ev: [c.around(h.s, h.e, 160)], msg: h.t + '.' });
  });
  reg('VAL-02', c => {
    const l = c.find('(?:FiO2|FiO₂|Fi02|фио2)' + GAP + '(\\d{1,3}(?:[.,]\\d+)?)').map(x => ({ ...x, v: c.T.num(x.m[1]) })); const a = l.find(x => x.v >= 0.21 && x.v <= 1), b = l.find(x => x.v >= 21 && x.v <= 100);
    if (a && b) c.add('VAL-02', { ev: [c.around(a.s, a.e, 140), c.around(b.s, b.e, 140)], msg: 'FiO₂ в карте записан и долей, и процентами.' });
  });
}));
