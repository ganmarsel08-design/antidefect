/*
 * Антидефект — экран проверки карты: загрузил → замечания → решение врача → отчёт Word.
 * Данные карты попадают в страницу только через textContent; разметка из файла не исполняется.
 */
(function () {
  'use strict';
  const E = window.DefectEngine, C = window.CheckCore, R = window.CheckReport, Cat = window.DefectCatalog, Src = window.DefectSources;
  const $ = id => document.getElementById(id);
  const h = (tag, props, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) { if (v === undefined || v === null || v === false) continue; if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v); } n.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false)); return n; };
  const mobile = () => window.matchMedia('(max-width:899px)').matches;
  let S = null; // состояние одной карты; при закрытии заменяется целиком

  // ── Экраны ───────────────────────────────────────────────────────────────────
  function screen(name) { for (const n of ['start', 'busy', 'result']) $(n).hidden = n !== name; $('tools').hidden = name !== 'result'; document.body.classList.toggle('res', name === 'result'); }
  function fail(msg) { $('err').textContent = msg; $('err').hidden = !msg; if (msg) $('err').scrollIntoView({ block: 'nearest' }); }
  let toastT;
  function hideToast() { clearTimeout(toastT); $('toast').classList.remove('show'); $('toast').replaceChildren(); }
  /** Кнопка в сообщении действует только на ту карту, для которой оно показано. */
  function toast(msg, undo, label) { const t = $('toast'), own = S; t.replaceChildren(msg, ...(undo ? [h('button', { onclick: () => { hideToast(); if (S && S === own) undo(); } }, label || 'Отменить')] : [])); t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), undo ? 5000 : 2600); }
  const nextFrame = () => new Promise(r => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 120); });

  // ── Загрузка ─────────────────────────────────────────────────────────────────
  const htmlToText = html => { const d = new DOMParser().parseFromString(html, 'text/html'); d.querySelectorAll('script,style,head').forEach(n => n.remove());
    d.querySelectorAll('br').forEach(n => n.replaceWith('\n')); d.querySelectorAll('td,th').forEach(n => { if (n.nextElementSibling) n.append(' | '); }); d.querySelectorAll('p,div,tr,li,h1,h2,h3,h4,h5,h6,table').forEach(n => n.append('\n')); return (d.body ? d.body.textContent : '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n'); };
  let loading = 0; // номер последней загрузки: результат более ранней не должен заменить открытую карту
  async function openFile(file) {
    fail(''); const my = ++loading;
    if (file.size > C.LIMIT.workBytes) return fail('Файл слишком большой.');
    screen('busy'); await nextFrame(); if (my !== loading) return;
    let bytes; try { bytes = new Uint8Array(await file.arrayBuffer()); } catch (e) { if (my !== loading) return; screen('start'); return fail('Не удалось прочитать файл. Если он открыт в другой программе, закройте его и попробуйте снова.'); }
    if (my !== loading) return;
    try {
      if (/\.json$/i.test(file.name) || (bytes[0] === 0x7B && bytes[1] !== 0x5C)) { const w = C.unpack(C.decodeText(bytes)); return await openText(w.text, w.name, w.warnings, w.decisions, true, my); }
      const r = await C.readFile(bytes, { readDocx: window.AntidefectDocx.readDocx, JSZip: window.JSZip, htmlToText });
      if (my !== loading) return;
      await openText(r.text, file.name, r.warnings, null, false, my);
    } catch (e) { if (my !== loading) return; screen('start'); fail(e instanceof C.CheckError ? e.message : 'Не удалось прочитать файл.'); }
  }
  async function openText(text, name, warnings, decisions, saved, load) {
    const my = load || ++loading; hideToast(); screen('busy'); await nextFrame(); if (my !== loading) return;
    S = { text, name: name || '', warnings: warnings || [], decisions: decisions || Object.create(null), filter: { status: 'all' }, sel: null, dirty: !saved, items: [], gone: [], marks: new Map() };
    try { analyse(); } catch (e) { S = null; screen('start'); return fail('Проверка не выполнена из-за ошибки программы. Текст карты не изменён и никуда не передан.'); }
    $('fname').textContent = S.name; $('paste').value = ''; $('bPaste').disabled = true; screen('result'); editMode(false); tab('list');
    window.scrollTo(0, 0); $('left').scrollTop = 0; $('right').scrollTop = 0; $('sum').focus({ preventScroll: true });
    if (!mobile() && S.items.length) select(S.items[0], { quiet: true });
  }
  function analyse() {
    const r = E.run(S.text), rec = C.reconcile(r.findings, S.decisions);
    S.r = r; S.gone = rec.gone; S.sel = null;
    S.items = r.findings.map((f, i) => ({ n: i + 1, f, key: rec.keys[i], get status() { return (S.decisions[this.key] || {}).status || null; }, get comment() { return (S.decisions[this.key] || {}).comment || ''; } }));
    summary(); drawDoc(); drawList();
  }

  // ── Сводка и фильтры ─────────────────────────────────────────────────────────
  function summary() {
    const c = C.counts(S.items), s = S.r.summary;
    $('sum').textContent = c.total ? `${c.total} ${C.plural(c.total, 'замечание', 'замечания', 'замечаний')}: ${[c.high && `${c.high} ${C.plural(c.high, 'существенное', 'существенных', 'существенных')}`, c.medium && `${c.medium} ${C.plural(c.medium, 'среднее', 'средних', 'средних')}`, c.low && `${c.low} ${C.plural(c.low, 'незначительное', 'незначительных', 'незначительных')}`].filter(Boolean).join(', ')}` : 'Замечаний не найдено';
    $('facts').textContent = ['Программа распознала: ' + [s.birth && 'рождение ' + s.birth, s.admission && 'поступление ' + s.admission, s.discharge && 'выписка ' + s.discharge, s.death && 'смерть ' + s.death, `${s.records} ${C.plural(s.records, 'запись', 'записи', 'записей')}, из них дневников ${s.diaries}`].filter(Boolean).join(', ') + '.'].join('');
    const n = [...S.r.notices, ...S.warnings.map(w => w + '.')];
    if (S.r.errors.length) n.push('Не сработали правила: ' + S.r.errors.map(e => e.rule).join(', ') + '. Проверка неполная.');
    if (S.gone.length) n.push(`В нынешнем тексте не ${S.gone.length === 1 ? 'находится' : 'находятся'} ${S.gone.length} ${C.plural(S.gone.length, 'замечание', 'замечания', 'замечаний')} с вашими решениями или комментариями. Подтверждённые войдут в отчёт отдельным списком, остальные — при выборе «Все, включая отклонённые».`);
    $('notices').replaceChildren(...(n.length ? [h('div', { class: 'notice' }, n.length === 1 ? n[0] : h('ul', {}, n.map(x => h('li', {}, x))))] : []));
  }
  function drawFilters() {
    const c = C.counts(S.items), f = S.filter, was = $('filters').contains(document.activeElement) ? document.activeElement : null, find = was && (was.dataset.status ? `[data-status="${was.dataset.status}"]` : `[aria-label="${was.getAttribute('aria-label')}"]`);
    if (!c.total) return $('filters').replaceChildren();
    const seg = [['all', 'Все', c.total], ['todo', 'Не проверены', c.todo], ['ok', 'Подтверждены', c.ok], ['no', 'Отклонены', c.no]];
    const opt = (all, pairs, key) => h('select', { 'aria-label': all, onchange: e => { f[key] = e.target.value; S.sel = null; drawList(); } }, h('option', { value: '' }, all), pairs.map(([v, t, k]) => h('option', { value: v, selected: f[key] === v }, `${t} (${k})`)));
    $('filters').replaceChildren(
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Решение' }, seg.map(([v, t, k]) => h('button', { type: 'button', 'aria-pressed': String(f.status === v), 'data-status': v, onclick: () => { f.status = v; S.sel = null; drawList(); } }, `${t} ${k}`))),
      h('div', { class: 'sel' },
        opt('Любая значимость', Object.entries(Cat.SEVERITIES).filter(([k]) => c[k]).map(([k, t]) => [k, t, c[k]]), 'severity'),
        opt('Любой вид', Object.entries(Cat.CLASSES).filter(([k]) => c.cls[k]).map(([k, t]) => [k, t, c.cls[k]]), 'cls'),
        opt('Любой раздел', Object.entries(c.group).map(([k, n]) => [k, k, n]), 'group')));
    if (find) { const n = $('filters').querySelector(find); if (n) n.focus({ preventScroll: true }); }
  }

  // ── Список замечаний ─────────────────────────────────────────────────────────
  const visible = () => C.filter(S.items, S.filter);
  function drawList() {
    drawFilters(); const v = visible();
    if (!S.items.length) $('list').replaceChildren(h('div', { class: 'empty' }, h('p', {}, `Ни одно из ${Cat.RULES.length} правил не сработало. Это не значит, что в карте нет дефектов: программа проверяет только то, что есть в списке правил.`), h('p', {}, h('button', { class: 'lnk', onclick: about }, 'Посмотреть правила'))));
    else if (!v.length) $('list').replaceChildren(h('div', { class: 'empty' }, h('p', {}, 'Под такие условия ничего не подходит. '), h('button', { class: 'lnk', onclick: () => { S.filter = { status: 'all' }; drawList(); } }, 'Показать все замечания')));
    else $('list').replaceChildren(...v.map(card));
    paintMarks();
  }
  const where = q => [q.label && !(q.place || '').toLowerCase().startsWith(q.label.toLowerCase()) && q.label, q.place, 'строка ' + q.line].filter(Boolean).join(' · ');
  function card(it) {
    const f = it.f, on = S.sel === it, st = it.status;
    const head = h('button', { type: 'button', class: 'fh', 'aria-expanded': String(on), onclick: () => on && mobile() ? select(null) : select(it), onkeydown: e => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; const all = [...document.querySelectorAll('.fh')], n = all[all.indexOf(e.currentTarget) + (e.key === 'ArrowDown' ? 1 : -1)]; if (n) { e.preventDefault(); n.focus(); } } },
      h('span', { class: 'num ' + f.severity, title: f.severityName }, String(it.n)),
      h('span', {}, h('span', { class: 'ft' }, f.title, st && h('span', { class: 'tag ' + st }, C.STATUS[st])), h('span', { class: 'fm', style: 'display:block' }, `${f.severityName} · ${f.clsName}`), h('span', { class: 'fs', style: on ? 'display:block' : '' }, f.message)));
    return h('div', { class: `f ${f.severity} ${st || ''} ${on ? 'sel1' : ''}`, 'data-n': it.n, 'data-rule': f.rule }, head, on && body(it));
  }
  function body(it) {
    const f = it.f, st = it.status;
    const cm = h('textarea', { class: 'cm', rows: 1, maxLength: C.LIMIT.comment, placeholder: 'Комментарий (необязательно)', 'aria-label': 'Комментарий', value: it.comment, oninput: e => { decide(it, { comment: e.target.value }); } });
    return h('div', { class: 'fb' },
      h('div', {}, f.evidence.map((q, i) => h('button', { type: 'button', class: 'q', style: i ? 'margin-top:6px' : '', title: 'Показать в документе', onclick: () => jump(it, i) }, h('span', {}, where(q) + ' · ', h('u', {}, 'показать')), '«' + q.quote + '»'))),
      h('div', { class: 'do' }, h('span', { class: 'lab' }, 'Что сделать. '), f.fix, ' ', h('button', { class: 'lnk small', type: 'button', onclick: () => copy(f.fix) }, 'Копировать')),
      h('details', { class: 'src' }, h('summary', {}, 'Основание: ' + f.sources.map(s => s.label.replace(/ от [\d.]+/, '')).join('; ')),
        h('p', {}, f.basis), f.limits && h('p', {}, h('b', {}, 'Когда это не дефект: '), f.limits),
        f.sources.map(s => h('p', {}, h('b', {}, s.title), ` (${s.label}, редакция от ${s.edition}).`, h('blockquote', {}, s.quote), h('span', { class: 'url' }, s.url))), h('p', { class: 'muted small' }, 'Правило ' + f.rule)),
      cm,
      h('div', { class: 'row acts' }, h('button', { type: 'button', class: 'btn' + (st === 'ok' ? ' on-ok' : ''), 'aria-pressed': String(st === 'ok'), 'data-act': 'ok', onclick: () => verdict(it, 'ok') }, 'Подтвердить'), h('button', { type: 'button', class: 'btn' + (st === 'no' ? ' on-no' : ''), 'aria-pressed': String(st === 'no'), 'data-act': 'no', onclick: () => verdict(it, 'no') }, 'Отклонить')));
  }
  function decide(it, d) {
    const old = S.decisions[it.key] || {}, x = { status: old.status || null, comment: old.comment || '', title: it.f.title, quote: it.f.evidence[0].quote, ...d };
    if (!x.status && !x.comment) delete S.decisions[it.key]; else S.decisions[it.key] = x; S.dirty = true;
  }
  /** Решение врача. Повторное нажатие снимает его; после решения открывается следующее непроверенное замечание. */
  function verdict(it, st) {
    const was = it.status, same = was === st; decide(it, { status: same ? null : st });
    if (same) return drawList(), reveal(it);
    const v = S.items.filter(x => C.filter([x], { ...S.filter, status: 'all' }).length), i = v.indexOf(it), next = v.slice(i + 1).concat(v.slice(0, Math.max(0, i))).find(x => !x.status && x !== it) || null;
    const undo = () => { decide(it, { status: was }); if (S.filter.status !== 'all') S.filter.status = 'all'; select(it); };
    if (next) select(next); else { S.sel = null; drawList(); $('left').scrollTop = 0; if (mobile()) window.scrollTo(0, 0); }
    toast(C.STATUS[st] + (next ? '' : '. Все замечания проверены'), undo);
  }
  function reveal(it, focus) { const n = document.querySelector(`.f[data-n="${it.n}"]`); if (!n) return; n.scrollIntoView({ block: mobile() ? 'start' : 'nearest' }); if (mobile()) window.scrollBy(0, -76); if (focus) n.querySelector('.fh').focus({ preventScroll: true }); }
  function select(it, o) {
    S.sel = it; drawList(); if (!it) return;
    if (!(o && o.quiet)) reveal(it, true);
    if (!mobile()) scrollDoc(it, 0);
  }

  // ── Документ ─────────────────────────────────────────────────────────────────
  function drawDoc() {
    const t = S.text, RANK = { high: 3, medium: 2, low: 1 }; S.marks = new Map();
    const ev = []; for (const it of S.items) it.f.evidence.forEach((q, i) => ev.push({ s: q.start, e: q.end, it, i })); ev.sort((a, b) => a.s - b.s);
    const frag = document.createDocumentFragment(); let pos = 0, n = 0;
    for (const line of t.split('\n')) {
      const s = pos, e = pos + line.length; pos = e + 1; n++;
      const here = line ? ev.filter(x => x.s < e && x.e > s) : [];
      const box = h('div', {});
      if (!here.length) box.textContent = line; else {
        const cut = [...new Set([s, e, ...here.flatMap(x => [Math.max(s, x.s), Math.min(e, x.e)])])].sort((a, b) => a - b);
        for (let k = 0; k < cut.length - 1; k++) {
          const a = cut[k], b = cut[k + 1], on = here.filter(x => x.s <= a && x.e >= b), txt = t.slice(a, b);
          if (!on.length) { box.append(txt); continue; }
          const m = h('mark', { onclick: () => { const c = on.map(x => x.it), i = c.indexOf(S.sel), it = c[(i + 1) % c.length]; if (!visible().includes(it)) S.filter = { status: 'all' }; if (mobile()) tab('list'); select(it); } }, txt);
          m._on = on; box.append(m); for (const x of on) { const key = x.it.n + ':' + x.i; if (!S.marks.has(key)) S.marks.set(key, []); S.marks.get(key).push(m); }
        }
      }
      frag.append(h('div', { class: 'l', 'data-n': n }, box));
    }
    S.rank = RANK; $('doc').replaceChildren(frag);
  }
  function paintMarks() {
    for (const m of new Set([...S.marks.values()].flat())) {
      const live = m._on.filter(x => x.it.status !== 'no'), top = live.sort((a, b) => S.rank[b.it.f.severity] - S.rank[a.it.f.severity])[0];
      m.className = [top ? top.it.f.severity : 'off', S.sel && m._on.some(x => x.it === S.sel) ? 'cur' : ''].join(' ').trim();
      m.title = m._on.map(x => `${x.it.n}. ${x.it.f.title}`).filter((x, i, a) => a.indexOf(x) === i).join('\n');
    }
  }
  function scrollDoc(it, i) { const m = S.marks.get(it.n + ':' + i); if (!m || $('doc').hidden) return; m[0].scrollIntoView({ block: 'center' }); }
  function jump(it, i) {
    if (!$('edit').hidden) { const a = $('area'), q = it.f.evidence[i]; let p = -1; for (let k = a.value.indexOf(q.quote); k >= 0; k = a.value.indexOf(q.quote, k + 1)) if (p < 0 || Math.abs(k - q.start) < Math.abs(p - q.start)) p = k; /* ближайшее к месту замечания */ if (p < 0) return toast('Этот фрагмент уже изменён'); if (mobile()) tab('doc'); a.focus(); a.setSelectionRange(p, p + q.quote.length); return; }
    if (mobile()) { tab('doc'); $('back').textContent = `К замечанию ${it.n}`; $('back').hidden = false; $('back').onclick = () => { tab('list'); reveal(it, true); }; }
    scrollDoc(it, i);
  }
  function tab(name) { $('result').dataset.tab = name; for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-pressed', String(b.dataset.tab === name)); $('back').hidden = true; if (mobile()) window.scrollTo(0, 0); }

  // ── Правка текста ────────────────────────────────────────────────────────────
  function editMode(on) { $('edit').hidden = !on; $('doc').hidden = on; $('dtools').hidden = on; $('dtitle').textContent = on ? 'Правка текста' : 'Документ'; if (on) { $('area').value = S.text; $('right').scrollTop = 0; $('area').focus({ preventScroll: true }); $('area').setSelectionRange(0, 0); $('area').scrollTop = 0; } }
  const unsaved = () => !!S && !$('edit').hidden && $('area').value !== S.text;
  /** Незавершённая правка применяется до сохранения и отчёта: иначе в файл попал бы прежний текст. Возвращает false, если текст применить нельзя. */
  const settle = () => { if (!unsaved()) return true; const t = S.text; recheck(); return S.text !== t || !unsaved(); };
  function cancelEdit() { const v = $('area').value, lost = unsaved(); editMode(false); if (lost) toast('Правка отброшена', () => { editMode(true); $('area').value = v; }, 'Вернуть'); }
  function recheck() {
    let t; try { t = C.checkText($('area').value); } catch (e) { return toast(e.message); }
    if (t === S.text) { editMode(false); return toast('Текст не изменился'); }
    const before = S.items.length, old = S.text; S.text = t;
    try { analyse(); } catch (e) { S.text = old; analyse(); return toast('Проверка не выполнена, прежний текст сохранён'); }
    S.dirty = true; editMode(false); if (mobile()) tab('list'); toast(`Проверено снова: было ${before}, стало ${S.items.length}`);
  }

  // ── Сохранение, копирование, отчёт ───────────────────────────────────────────
  const today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return { file: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, ru: `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}` }; };
  // Имена файлов — латиницей: кириллицу Chromium при открытии страницы с диска заменяет на «download» без расширения.
  function download(data, name, type) { const u = URL.createObjectURL(new Blob([data], { type })), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000); }
  const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  function save() { if (!settle()) return false; download(C.pack({ ...S, engine: E.VERSION, saved: today().ru }), `antidefect-rabota-${today().file}.json`, 'application/json'); S.dirty = false; toast('Файл работы сохранён. В нём полный текст карты — храните его как саму карту'); return true; }
  async function copy(t) {
    try { await navigator.clipboard.writeText(t); } catch (e) { const a = h('textarea', { value: t, style: 'position:fixed;opacity:0' }); document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { ok = false; } a.remove(); if (!ok) return toast('Не удалось скопировать: выделите текст и нажмите Ctrl+C'); }
    toast('Скопировано');
  }
  /** Данные отчёта; маскирование применяется к цитатам, текстам замечаний, комментариям и имени файла. */
  function reportData(o) {
    const spans = o.mask ? C.maskSpans(S.text) : [], any = s => { if (!o.mask || !s) return s || ''; s = C.maskLoose(s, S.text, spans); return C.maskRange(s, C.maskSpans(s, spans.known), 0, s.length); };
    const items = S.items.filter(i => o.scope === 'all' || (o.scope === 'ok' ? i.status === 'ok' : i.status !== 'no')), hidden = S.items.length - items.length, sm = S.r.summary, seen = new Set(), acts = [];
    for (const i of items) for (const s of i.f.sources) if (!seen.has(s.number)) { seen.add(s.number); acts.push(s); }
    return { date: today().ru, version: E.VERSION, name: o.mask ? '' : S.name, reviewer: o.who || '', masked: o.mask, scope: hidden ? `Не вошли в отчёт по выбору врача: ${hidden}.` : '',
      summary: [['Поступление — выписка', [sm.admission || 'не найдено', sm.death ? sm.death + ' (летальный исход)' : sm.discharge || 'не найдено'].join(' — ')]],
      notices: [...S.r.notices, ...S.warnings.map(w => w + '.'), ...(S.r.errors.length ? ['Не сработали правила: ' + S.r.errors.map(e => e.rule).join(', ') + '.'] : [])],
      items: items.map((i, k) => ({ n: k + 1, title: i.f.title, cls: i.f.clsName, severity: i.f.severityName, sevKey: i.f.severity, place: i.f.place.section, line: i.f.place.line, message: any(i.f.message), quotes: i.f.evidence.map(q => ({ ...q, quote: o.mask ? C.maskRange(S.text, spans, q.start, q.end) : q.quote })), fix: i.f.fix, basis: i.f.basis, sources: i.f.sources, limits: i.f.limits, status: i.status, comment: any(i.comment) })),
      gone: S.gone.filter(g => o.scope === 'all' ? g.status || g.comment : g.status === 'ok').map(g => ({ title: g.title, quote: any(g.quote), status: g.status, comment: any(g.comment) })), acts };
  }
  function askReport() { if (!settle()) return; const c = C.counts(S.items); $('nOpen').textContent = `(${c.ok + c.todo})`; $('nOk').textContent = `(${c.ok})`; $('nAll').textContent = `(${c.total})`; $('dReport').returnValue = ''; $('dReport').showModal(); }
  async function makeReport() {
    try { const d = reportData({ scope: document.querySelector('input[name=scope]:checked').value, mask: $('mask').checked, who: $('who').value.trim() }); download(await R.build(d, window.JSZip), `antidefect-otchet-${today().file}.docx`, DOCX); toast('Отчёт сохранён в загрузки'); } catch (e) { toast('Не удалось собрать отчёт'); }
  }
  function close() { S = null; loading++; hideToast(); $('mask').checked = true; document.querySelector('input[name=scope]').checked = true; for (const id of ['doc', 'list', 'filters', 'notices']) $(id).replaceChildren(); for (const id of ['fname', 'sum', 'facts']) $(id).textContent = ''; $('area').value = ''; $('who').value = ''; $('file').value = ''; fail(''); screen('start'); window.scrollTo(0, 0); }
  function askClose() { if (!S.dirty && !unsaved()) return close(); $('dClose').returnValue = ''; $('dClose').showModal(); }

  // ── Справка ──────────────────────────────────────────────────────────────────
  function about() {
    if (!$('aRules').firstChild) {
      $('aLead').textContent = `Версия ${E.VERSION}: ${Cat.RULES.length} правил, у каждого — пункт действующего акта. Тексты актов сверены с adilet.zan.kz ${Src.CHECKED}.`;
      for (const [g, name] of Object.entries(Cat.GROUPS)) { const l = Cat.RULES.filter(r => r.id.split('-')[0] === g); $('aRules').append(h('details', {}, h('summary', {}, `${name} (${l.length})`), h('ul', {}, l.map(r => h('li', {}, r.title + '. ', h('span', { class: 'muted' }, r.applies + ' ' + r.sources.map(s => Src.get(s).label).join('; ') + '.')))))); }
      for (const a of Object.values(Src.ACTS)) $('aActs').append(h('p', { style: 'margin-bottom:8px' }, `${a.number} от ${a.date}. ${a.title}. Редакция от ${a.edition}. `, h('span', { class: 'url' }, a.url)));
      $('aActs').append(h('p', { class: 'muted' }, 'Сверка с клиническими протоколами неонатологии (РДС, НЭК, сепсис и другие) — в отдельной программе antidefect-expert.html.'));
    }
    $('dAbout').showModal(); $('dAbout').scrollTop = 0;
  }

  // ── События ──────────────────────────────────────────────────────────────────
  $('bFile').onclick = () => $('file').click();
  $('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); };
  $('paste').oninput = () => { $('bPaste').disabled = !$('paste').value.trim(); };
  $('bPaste').onclick = () => { fail(''); try { openText(C.checkText($('paste').value), 'Вставленный текст'); } catch (e) { fail(e.message); } };
  document.querySelectorAll('[data-sample]').forEach(b => { b.onclick = () => { const s = window.CheckSamples[+b.dataset.sample]; openText(C.checkText(s.text), s.name, [], null, true); }; });
  window.addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.toggle('over', !$('start').hidden); });
  window.addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').classList.remove('over'); });
  window.addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('over'); const l = e.dataTransfer ? [...e.dataTransfer.files] : []; if (!l.length) return; if (S) return toast('Сначала закройте текущую карту'); if (l.length > 1) return fail(`Выбрано файлов: ${l.length}. Карты проверяются по одной — перетащите один файл.`); openFile(l[0]); });
  $('bReport').onclick = askReport; $('bSave').onclick = save; $('bClose').onclick = askClose; $('bAbout').onclick = $('bAbout2').onclick = about; $('bAboutX').onclick = () => $('dAbout').close();
  $('dReport').addEventListener('close', () => { if ($('dReport').returnValue === 'ok') makeReport(); });
  $('dClose').addEventListener('close', () => { const v = $('dClose').returnValue; if (v === 'save') { if (save()) close(); } else if (v === 'drop') close(); });
  $('bEdit').onclick = () => editMode(true); $('bCancel').onclick = cancelEdit; $('bRecheck').onclick = recheck; $('bCopy').onclick = () => copy(S.text);
  $('bZeros').onclick = () => { const r = C.cleanZeros($('area').value); if (r.n) $('area').value = r.text; toast(r.n ? `Удалено пустых полей: ${r.n}` : 'Пустых служебных полей нет'); };
  $('bText').onclick = async () => { try { download(await R.textDoc(C.normalize($('area').value), window.JSZip), `antidefect-karta-${today().file}.docx`, DOCX); } catch (e) { toast('Не удалось собрать файл'); } };
  document.querySelectorAll('.tabs button').forEach(b => { b.onclick = () => tab(b.dataset.tab); });
  window.addEventListener('beforeunload', e => { if (S && (S.dirty || unsaved())) { e.preventDefault(); e.returnValue = ''; } });
})();
