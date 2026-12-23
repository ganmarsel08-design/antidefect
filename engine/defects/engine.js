/*
 * Антидефект — запуск правил проверки документации.
 *
 * Как устроено: правила регистрируются по идентификатору каталога (DefectEngine.register), каждое получает общий контекст
 * и сообщает замечания через ctx.add. Новая специальность = новый файл с правилами и строки в каталоге; ядро не меняется.
 *
 * Гарантии, которые проверяет само ядро:
 *   • каждая цитата — дословный фрагмент исходного текста (quote === text.slice(start, end));
 *   • у каждого замечания есть место в документе, источник, основание и подсказка исправления;
 *   • правило не может повысить класс замечания относительно каталога до «подтверждённого дефекта»;
 *   • исходный текст не изменяется, данные между вызовами не сохраняются (карты разных пациентов не смешиваются).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./text.js'), require('./dict.js'), require('./model.js'), require('./catalog.js'), require('./sources.js'));
  else root.DefectEngine = factory(root.DefectText, root.DefectDict, root.DefectModel, root.DefectCatalog, root.DefectSources);
}(typeof self !== 'undefined' ? self : this, function (T, D, Model, Catalog, Sources) {
  'use strict';
  const VERSION = '4.0.0-rc.1';
  const REG = {};
  const register = (id, fn) => { if (!Catalog.byId[id]) throw new Error('правила нет в каталоге: ' + id); if (REG[id]) throw new Error('правило уже зарегистрировано: ' + id); REG[id] = fn; };
  const RANK = { confirmed: 3, likely: 2, missing: 1, format: 0 }, SEV = { high: 0, medium: 1, low: 2 }, CLS = { confirmed: 0, likely: 1, missing: 2, format: 3 };
  const TYPE_NAMES = { passport: 'Паспортная часть', adm: 'Осмотр при поступлении', diary: 'Дневник', head: 'Осмотр заведующего', cons: 'Консилиум', just: 'Обоснование диагноза', consent: 'Согласие', consult: 'Консультация', orders: 'Лист назначений', newborn: 'Сведения о новорождённом', mother: 'Анамнез матери', labs: 'Обследования', recom: 'Рекомендации', obs: 'Лист наблюдения',
    epi: 'Эпикриз', stageEpi: 'Этапный эпикриз', deathEpi: 'Посмертный эпикриз', preop: 'Предоперационный эпикриз', anesth: 'Анестезиолог', op: 'Протокол операции', transf: 'Протокол трансфузии', pretransf: 'Предтрансфузионный эпикриз', resus: 'Реанимация', pathology: 'Патологоанатомическое исследование' };

  /** Рабочие дни РК: выходные, фиксированные праздники и перенос праздника с выходного на ближайший рабочий день (кроме 7 января). */
  const offCache = {};
  function offDays(y) {
    if (offCache[y]) return offCache[y];
    const list = D.HOLIDAYS.filter(h => { const r = D.HOLIDAYS_BY_YEAR[h]; return !r || (y >= r[0] && y <= r[1]); }), set = new Set(list.map(h => T.dayNo(y, +h.slice(0, 2), +h.slice(3))));
    for (const h of list) { const n = T.dayNo(y, +h.slice(0, 2), +h.slice(3)); if (h !== '01-07' && [0, 6].includes(T.weekday(n))) { let k = n + 1; while (set.has(k) || [0, 6].includes(T.weekday(k))) k++; set.add(k); } }
    if (D.KURBAN[y]) set.add(T.dayNo(y, +D.KURBAN[y].slice(0, 2), +D.KURBAN[y].slice(3)));
    return (offCache[y] = set);
  }
  const isWorkday = n => ![0, 6].includes(T.weekday(n)) && !offDays(T.fromDay(n).y).has(n);
  const addWorkdays = (n, k) => { while (k > 0) { n++; if (isWorkday(n)) k--; } return n; };

  function context(text, opts) {
    const M = Model.build(text), F = M.facts, R = M.records;
    const has = (src, flags) => new RegExp(T.L + '(?:' + src + ')', flags || 'iu').test(text);
    const find = (src, s = 0, e = text.length) => T.all(new RegExp(T.L + '(?:' + src + ')', 'giu'), text.slice(s, e)).map(m => ({ s: m.index + s, e: m.index + s + m[0].length, m }));
    /** Есть ли утвердительное (не отрицаемое) упоминание. */
    const affirmed = (src, s, e) => find(src, s, e).find(x => !T.negated(text, x.s, x.e)) || null;
    const ctx = { text, M, F, R, T, D, has, find, affirmed, isWorkday, addWorkdays, opts: opts || {}, findings: [] };
    /** Упоминания диагноза из словаря; сокращения — только прописными и целым словом. */
    ctx.dx = (q, s, e) => find('(?:' + q.re + ')', s, e).filter(x => { const w = /^[\p{L}]+/u.exec(x.m[0]); return !(w && D.ACRONYM.test(w[0]) && (w[0] !== w[0].toUpperCase() || (x.m[0].length === w[0].length && /\p{L}/u.test(text[x.e] || '')))); });
    ctx.recs = (...t) => R.filter(r => t.includes(r.type));
    ctx.doctorRecs = R.filter(r => M.diaryLike.has(r.type) && r.type !== 'pathology');
    ctx.recName = r => r ? (TYPE_NAMES[r.type] || r.type) + (r.day ? ' ' + T.fmtDay(r.day) : '') + (r.time ? ' ' + hm(r.time) : '') : '';
    /** Предложение (или строка) вокруг позиции: точная цитата без лишних пробелов, не длиннее max. */
    ctx.around = (s, e, max = 220) => {
      let a = s, b = e;
      while (a > 0 && text[a - 1] !== '\n' && s - a < max / 2 && !(/[.;!?]/.test(text[a - 1]) && /\s/.test(text[a]) && s - a > 0)) a--;
      while (b < text.length && text[b] !== '\n' && b - a < max && !(/[.;!?]/.test(text[b]) && (b + 1 >= text.length || /\s/.test(text[b + 1])))) b++;
      while (a < s && /[^\p{L}\p{N}]/u.test(text[a]) && !/[«"([+\-–]/.test(text[a])) a++;
      if (a > 0 && a < s && /[\p{L}\p{N}]/u.test(text[a - 1])) while (a < s && /[\p{L}\p{N}]/u.test(text[a])) a++; // не резать слово
      while (a < s && /\s/.test(text[a])) a++;
      if (b < text.length && /[\p{L}\p{N}]/u.test(text[b]) && b > e) while (b > e && /[\p{L}\p{N}]/u.test(text[b - 1])) b--;
      while (b > e && /\s/.test(text[b - 1])) b--;
      return ctx.ev(a, b);
    };
    ctx.ev = (s, e, label) => { while (s < e && /\s/.test(text[s])) s++; while (e > s && /\s/.test(text[e - 1])) e--; e = Math.min(e, text.length); return { start: s, end: e, quote: text.slice(s, e), ...(label ? { label } : {}) }; };
    ctx.head = (r, max = 140) => { let a = r.start; while (a < r.end - 1 && /\s/.test(text[a])) a++; const nl = text.indexOf('\n', Math.max(r.headEnd || a, a)); return ctx.ev(a, Math.min(r.end, nl < 0 ? r.end : nl, a + max)); };
    ctx.lab = (e, label) => ({ ...e, label });
    /** Место, к которому привязывается замечание об отсутствии записи. */
    ctx.anchor = () => (F.adm ? ctx.around(F.adm.start, F.adm.end) : R.length ? ctx.head(R[0]) : ctx.ev(text.search(/\S/), text.search(/\S/) + 80));
    ctx.add = (rule, o) => {
      const c = Catalog.byId[rule]; let cls = o.cls || c.cls;
      if (cls === 'confirmed' && c.cls !== 'confirmed' && !o.explicit) cls = c.cls;
      const ev = (o.ev || []).filter(Boolean).filter(x => x.end > x.start); if (!ev.length) ev.push(ctx.anchor());
      ctx.findings.push({ rule, cls, severity: o.severity || c.severity, title: o.title || c.title, message: String(o.msg).replace(/^[а-яёәіңғүұқөһ]/u, x => x.toUpperCase()), evidence: ev, fix: o.fix || c.fix, basis: c.basis, limits: c.not, sources: c.sources });
    };
    Object.assign(ctx, flags(ctx));
    return ctx;
  }
  const hm = t => String(t.h).padStart(2, '0') + ':' + String(t.mi).padStart(2, '0');

  /** Признаки карты, от которых зависит применимость правил. */
  function flags(ctx) {
    const { F, has, find, text, M, R } = ctx, out = {};
    const ageDays = F.born && F.adm ? F.adm.day - F.born.day : null;
    const neoWords = find('новорожд\\p{L}*|недонош\\p{L}*|гестаци\\p{L}*|апгар|неонат\\p{L}*|нәресте\\p{L}*|шала\\s+туыл|(?:сутки|суток|сут\\.?)\\s+жизни|пуповин\\p{L}*').length;
    const motherChart = has('роженица|родильниц\\p{L}*|(?:период|биомеханизм)\\s+родов|раскрыти\\p{L}*\\s+(?:шейки|маточного)|потуг\\p{L}*|пап[её]рная|босанушы') && !(ageDays !== null && ageDays >= 0 && ageDays <= 60);
    const born = F.born && (ageDays === null ? null : ageDays);
    out.newborn = born !== null && born !== undefined ? born >= -2 && born <= 28 : (!motherChart && neoWords >= 3);
    out.neonatal = out.newborn;
    out.child = !out.newborn && ageDays !== null && ageDays > 28 && ageDays < 18 * 365.25;
    out.motherChart = !out.newborn && (motherChart || (has('роды|родоразрешен\\p{L}*|беременност\\p{L}*|кесарев\\p{L}*') && has('акушер\\p{L}*|роддом|родильн\\p{L}*|перинатальн\\p{L}*\\s+центр')));
    // Дневной стационар, программный гемодиализ: упомянут как место лечения, а не как рекомендация на будущее
    out.dayHospital = !!find('дневн\\p{L}*\\s+стационар\\p{L}*|стационарозамещающ\\p{L}*|күндізгі\\s+стационар\\p{L}*').find(x => !/(?:направ|рекоменд|переве|продолж|показан|ранее|перевод|в\s+условия)\p{L}*[^.\n]{0,50}$/iu.test(text.slice(M.lineStart(x.s), x.s)) && !['recom', 'morbi', 'vitae'].includes((M.fieldAt(x.s) || {}).name)) || find('сеанс\\p{L}*\\s+(?:программн\\p{L}*\\s+)?(?:гемо)?диализ\\p{L}*').length >= 3 && has('программн\\p{L}*\\s+(?:гемо)?диализ\\p{L}*|(?:3|2|три|два)\\s*раза?\\s*в\\s+неделю') && !has('реанимац\\p{L}*|ОРИТ|ОАРИТ');
    out.lethal = F.death.some(d => !d.mother && !d.anam) || R.some(r => r.type === 'deathEpi');
    // Переливание: протокол или утвердительная запись о проведённой трансфузии
    const NOTDONE = /^[\s:–—-]*(?:не\s+(?:провод|требов|показан|выполн|было)|нет(?!\p{L})|отрица|жүргізілме|жоқ|в\s+(?:19|20)\d\d|ранее|(?:19|20)\d\d\s*(?:г|ж))/iu, done = r => { const a = text.slice(r.start, r.end).replace(/^[^:\n]{0,60}?(?=[:–—]|\s+не\s|\s+в\s+(?:19|20)\d\d)/u, ''); return !NOTDONE.test(a); };
    const tr = R.find(r => r.type === 'transf' && done(r)) || null;
    const tm = tr ? null : find('(?:перелит\\p{L}*|проведен\\p{L}*\\s+(?:гемо)?трансфузи\\p{L}*|(?:гемо)?трансфузи\\p{L}*\\s+(?:эр\\p{L}*|СЗП|тромбо\\p{L}*|свежезаморож\\p{L}*|плазм\\p{L}*)|переливани\\p{L}*\\s+(?:эр\\p{L}*|СЗП|тромбо\\p{L}*|свежезаморож\\p{L}*|плазм\\p{L}*|компонент\\p{L}*)|құйылды|қан\\s+құю\\s+жүргізілді)')
      .find(x => !ctx.T.negated(text, x.s, x.e) && !M.isMother(x.s) && !/(?:планир|показан|решен|при\s+(?:сниж|необход)|нужда|вопрос|согласи|в\s+анамнезе|ранее|готов|порог|кристаллоид|коллоид|физраствор|физ\.?\s?р|раствор|глюкоз|Рингер|NaCl|натри|в\s+(?:19|20)\d\d\s*(?:г|$)|не\s+провод)/iu.test(text.slice(...ctx.T.clauseBounds(text, x.s, x.e))) && !['recom', 'morbi', 'vitae', 'planTreat', 'planBoth'].includes((M.fieldAt(x.s) || {}).name)) || null;
    out.transfusion = tr ? { rec: tr } : tm ? { at: tm } : null;
    // Операция в эту госпитализацию
    const op = R.find(r => r.type === 'op') || null;
    const om = op ? null : find('(?:выполнен\\p{L}*|проведен\\p{L}*|произведен\\p{L}*|жасалды)\\s+(?:\\p{L}+\\s+){0,2}?(?:операци\\p{L}*|аппендэктоми\\p{L}*|холецистэктоми\\p{L}*|лапаротоми\\p{L}*|лапароскопи\\p{L}*|герниопластик\\p{L}*|грыжесечени\\p{L}*|кесарев\\p{L}*|резекци\\p{L}*|остеосинтез\\p{L}*|остеотоми\\p{L}*|эндопротезировани\\p{L}*|стентировани\\p{L}*|лигировани\\p{L}*|ушивани\\p{L}*|ота(?!\\p{L}))|(?:операци\\p{L}*|аппендэктоми\\p{L}*|холецистэктоми\\p{L}*|лапаротоми\\p{L}*|герниопластик\\p{L}*|грыжесечени\\p{L}*|кесарев\\p{L}*\\s+сечени\\p{L}*)\\s+(?:выполнен|проведен|произведен)\\p{L}*|(?:операция\\p{L}*|ота|остеосинтез|аппендэктомия|холецистэктомия|лапароскопия|лапаротомия)\\s+(?:жасалды|жасалған|орындалды)|операци\\p{L}*\\s*(?::|от)\\s*(?=\\d|\\p{L})|\\d+[-\\p{L}]*\\s+сутки\\s+после\\s+операции|ота\\s+жасалды|(?:вскрыт|дренирован|ушит|удал[её]н|иссечен|ампутирован|резецирован)\\p{L}*[^.\\n]{0,80}под\\s+(?:\\p{L}+\\s+){0,2}(?:анестези|наркоз)\\p{L}*')
      .find(x => { const f = (M.fieldAt(x.s) || {}).name; const sent = text.slice(...ctx.T.clauseBounds(text, x.s, x.e)); const d = M.datesIn(x.s, Math.min(text.length, x.e + 60)).find(q => q.valid && q.day); const rec = M.recAt(x.s);
        return !ctx.T.negated(text, x.s, x.e) && !M.isMother(x.s) && !['morbi', 'vitae', 'recom', 'allergy', 'planTreat', 'planBoth', 'mother'].includes(f) && !(rec && ['mother', 'adm', 'newborn'].includes(rec.type)) && !/(?:анамнез|ранее|планир|показан|отказ|(?<![.\d])(?:19|20)\d\d\s*(?:г|ж|$|[,;)])|в\s+20\d\d|в\s+19\d\d|году|назад|рекоменд|нужда|консультац|жизни|не\s+показан)/iu.test(sent) && !(d && F.adm && d.day < F.adm.day); }) || null;
    out.operation = op ? { rec: op } : om ? { at: om } : null;
    out.end = F.dea || F.dis;
    out.profile = [out.newborn && 'neonatal', out.motherChart && 'obstetric', out.operation && 'surgery', out.transfusion && 'transfusion', out.lethal && 'kili', has('ИВЛ|реанимац\\p{L}*|ОРИТ|ОАРИТ|ПИТ|ӨЖЖ') && 'icu'].filter(Boolean);
    return out;
  }

  function lineCol(text, pos) { let l = 1, i = -1, last = -1; while ((i = text.indexOf('\n', i + 1)) !== -1 && i < pos) { l++; last = i; } return { line: l, col: pos - last }; }
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };

  function run(text, opts) {
    if (typeof text !== 'string') throw new TypeError('нужен текст карты');
    const ctx = context(text, opts), errors = [];
    if (text.trim()) for (const r of Catalog.RULES) {
      const fn = REG[r.id]; if (!fn || (opts && opts.only && !opts.only.includes(r.id))) continue;
      const n = ctx.findings.length;
      try { fn(ctx); } catch (e) { ctx.findings.length = n; errors.push({ rule: r.id, message: String(e && e.message || e) }); }
    }
    const seen = new Set(), out = [];
    for (const f of ctx.findings) {
      const ev = []; for (const x of f.evidence) if (!ev.some(y => y.start === x.start && y.end === x.end)) ev.push(x);
      if (!ev.length || ev.some(x => !x.quote || x.quote !== text.slice(x.start, x.end))) { errors.push({ rule: f.rule, message: 'цитата не совпадает с текстом' }); continue; } // замечание без точной цитаты не показывается
      const key = f.rule + '|' + ev.map(x => x.start).join(','); if (seen.has(key)) continue; seen.add(key);
      const rec = ctx.M.recAt(ev[0].start), lc = lineCol(text, ev[0].start);
      out.push({ ...f, id: f.rule + '-' + hash(f.rule + ev.map(x => x.quote).join('|') + '#' + ev[0].start), evidence: ev.map(x => ({ ...x, place: ctx.recName(ctx.M.recAt(x.start)), line: lineCol(text, x.start).line })),
        place: { section: ctx.recName(rec), line: lc.line }, sources: f.sources.map(Sources.get), clsName: Catalog.CLASSES[f.cls], severityName: Catalog.SEVERITIES[f.severity], group: Catalog.GROUPS[f.rule.split('-')[0]] });
    }
    out.sort((a, b) => SEV[a.severity] - SEV[b.severity] || CLS[a.cls] - CLS[b.cls] || a.evidence[0].start - b.evidence[0].start);
    const F = ctx.F, d = x => x && x.day ? T.fmtDay(x.day) : null;
    return { version: VERSION, findings: out, errors, profile: ctx.profile, summary: { birth: d(F.born), admission: d(F.adm), discharge: d(F.dis), death: d(F.dea), records: ctx.R.filter(r => r.type !== 'passport').length, diaries: ctx.recs('diary').length },
      records: ctx.R.map(r => ({ type: r.type, name: ctx.recName(r), start: r.start, end: r.end, day: r.day, time: r.time ? hm(r.time) : null })), notices: notices(ctx) };
  }
  /** О чём программа обязана предупредить: чего она не смогла определить. */
  function notices(ctx) {
    const n = [], { F } = ctx;
    if (!F.adm) n.push('Дата поступления не найдена: сроки осмотров и диагноза не проверялись.');
    if (!F.dis && !F.dea) n.push('Дата выписки не найдена: проверка идёт до последней датированной записи.');
    if (F.adm && (!ctx.recs('adm').length || !ctx.recs('epi', 'deathEpi').length || ctx.recs('diary').length < 2)) n.push('Похоже, загружена не вся карта. Замечания «Отсутствие данных» означают только, что записи нет в этом тексте.');
    if (ctx.dayHospital) n.push('Похоже на дневной стационар или программный гемодиализ: сроки ежедневных записей, диагноза и осмотра заведующего не проверялись.');
    if (F.dis || F.dea) n.push('Если данные карты уже подтверждены при выписке, исправлять их нельзя (примечание к форме № 001/у): оформляется письменное пояснение, порядок — в службе внутренней экспертизы. Варианты исправления относятся к карте, которая ещё не закрыта.');
    if (!ctx.recs('diary', 'adm', 'head').length) n.push('Врачебные осмотры и дневники в тексте не распознаны: проверка записей неполная.');
    return n;
  }
  return { VERSION, register, run, context, isWorkday, addWorkdays, REG, TYPE_NAMES, hm, RANK };
}));
