/*
 * Антидефект — отчёт и текст карты в формате .docx (Office Open XML, архив собирает JSZip). Без сети и без шаблонов.
 * Вход — уже отобранные замечания; маскирование выполняет вызывающий код (CheckCore), здесь только разметка.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CheckReport = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const x = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // Готовая разметка — объект {xml}, обычная строка — всегда текст: строка из карты не может стать разметкой.
  const run = (t, o = {}) => ({ xml: `<w:r>${o.b || o.i || o.color || o.sz ? `<w:rPr>${o.b ? '<w:b/>' : ''}${o.i ? '<w:i/>' : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}${o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : ''}</w:rPr>` : ''}${String(t).split('\n').map(l => `<w:t xml:space="preserve">${x(l)}</w:t>`).join('<w:br/>')}</w:r>` });
  const p = (runs, o = {}) => `<w:p><w:pPr>${o.style ? `<w:pStyle w:val="${o.style}"/>` : ''}${o.keep ? '<w:keepNext/>' : ''}${o.bar ? `<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="${o.bar}"/></w:pBdr>` : ''}${o.after !== undefined || o.before !== undefined ? `<w:spacing${o.before !== undefined ? ` w:before="${o.before}"` : ''}${o.after !== undefined ? ` w:after="${o.after}"` : ''}/>` : ''}${o.ind ? `<w:ind w:left="${o.ind}"/>` : ''}</w:pPr>${[].concat(runs).map(r => (typeof r === 'string' ? run(r) : r).xml).join('')}</w:p>`;
  const cell = (inner, w, o = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ''}</w:tcPr>${inner}</w:tc>`;
  function table(widths, rows, head) {
    const b = n => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="B9BDCC"/>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, c) => a + c, 0)}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(b).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`
      + rows.map((r, i) => `<w:tr><w:trPr><w:cantSplit/>${head && i === 0 ? '<w:tblHeader/>' : ''}</w:trPr>${r.map((c, k) => cell([].concat(c).map(v => p(run(v, { b: head && i === 0, sz: 20 }), { after: 0 })).join(''), widths[k], head && i === 0 ? { fill: 'EEF0F6' } : {})).join('')}</w:tr>`).join('') + '</w:tbl>';
  }
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="ru-RU"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>`
    + `<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:spacing w:after="60"/></w:pPr><w:rPr><w:b/><w:sz w:val="34"/><w:szCs w:val="34"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="320" w:after="100"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>`
    + `<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="260" w:after="60"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="25"/><w:szCs w:val="25"/></w:rPr></w:style></w:styles>`;
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  async function zip(JSZip, body, title, footer) {
    const z = new JSZip(), H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', opt = { date: new Date(Date.UTC(2026, 0, 1)) };
    z.file('[Content_Types].xml', H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>', opt);
    z.file('_rels/.rels', H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>', opt);
    z.file('docProps/core.xml', H + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${x(title)}</dc:title></cp:coreProperties>`, opt);
    z.file('word/_rels/document.xml.rels', H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>', opt);
    z.file('word/styles.xml', STYLES, opt);
    const fld = c => `<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:instrText xml:space="preserve"> ${c} </w:instrText></w:r><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>`;
    z.file('word/footer1.xml', H + `<w:ftr ${NS}><w:p><w:pPr><w:jc w:val="center"/></w:pPr>${run(footer ? footer + ' · стр. ' : 'стр. ', { sz: 18, color: '5A5F78' }).xml}${fld('PAGE')}${run(' из ', { sz: 18, color: '5A5F78' }).xml}${fld('NUMPAGES')}</w:p></w:ftr>`, opt);
    z.file('word/document.xml', H + `<w:document ${NS}><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1200" w:header="600" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`, opt);
    return z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }
  const BAR = { high: 'B3261E', medium: '855600', low: '2A5788' };
  /**
   * d: { date, version, name, reviewer, summary, notices[], masked, scope, skipped, items: [{ n, title, cls, severity, sevKey, place, line, message, quotes:[{place,line,quote,label}], fix, basis, sources:[{label,edition,quote,url}], limits, status, comment }], gone:[{title,quote,status,comment}], acts:[{number,date,title,edition,url}] }
   */
  function build(d, JSZip) {
    const b = [];
    b.push(p(run('Предварительная проверка медицинской карты'), { style: 'Title' }));
    b.push(p(run([d.name, d.date, 'программа «Антидефект» ' + d.version].filter(Boolean).join(' · '), { sz: 20, color: '5A5F78' })));
    const c = k => d.items.filter(k).length;
    b.push(table([4850, 4850], [
      ['Существенных замечаний', String(c(i => i.sevKey === 'high'))], ['Средних', String(c(i => i.sevKey === 'medium'))], ['Незначительных', String(c(i => i.sevKey === 'low'))],
      ['Врач подтвердил / отклонил / не проверил', `${c(i => i.status === 'ok')} / ${c(i => i.status === 'no')} / ${c(i => !i.status)}`],
      ...(d.summary || []), ...(d.reviewer ? [['Проверил', d.reviewer]] : []),
    ]));
    b.push(p(run('Это подсказка врачу, а не экспертное заключение: отчёт не заменяет экспертизу ФСМС, КиЛИ и решение врача. «Отсутствие данных» означает, что записи нет в загруженном тексте; в самой карте она может быть.', { sz: 21 }), { before: 160 }));
    if (d.scope) b.push(p(run(d.scope, { sz: 21 })));
    if (d.masked) b.push(p(run('ФИО, ИИН, телефоны, адреса и номера карт скрыты автоматически. Перед передачей отчёта проверьте его глазами: автоматика может пропустить личные данные.', { sz: 21 })));
    for (const n of d.notices || []) b.push(p([run('Внимание. ', { b: 1, sz: 21 }), run(n, { sz: 21 })]));
    b.push(p(run('Замечания'), { style: 'Heading1' }));
    if (!d.items.length) b.push(p('Замечаний, отвечающих выбранным условиям, нет. Это не означает, что карта не содержит дефектов: программа проверяет только правила из своего перечня.'));
    for (const i of d.items) {
      b.push(p(run(`${i.n}. ${i.title}`), { style: 'Heading2' }));
      b.push(p(run([i.severity, i.cls, i.place, 'строка ' + i.line].filter(Boolean).join(' · '), { sz: 20, color: BAR[i.sevKey] || '5A5F78' }), { keep: 1, after: 60 }));
      b.push(p(i.message));
      i.quotes.forEach(q => b.push(p([run('«' + q.quote + '»', { i: 1, sz: 22 }), run(`  — ${[q.label && !(q.place || '').toLowerCase().startsWith(q.label.toLowerCase()) && q.label, q.place, 'строка ' + q.line].filter(Boolean).join(', ')}`, { sz: 18, color: '5A5F78' })], { bar: 'B9BDCC', ind: 240, after: 60 })));
      b.push(p([run('Что сделать. ', { b: 1 }), run(i.fix)], { before: 80 }));
      b.push(p([run('Почему это замечание. ', { b: 1 }), run(i.basis)]));
      i.sources.forEach(s => b.push(p([run('Источник: ', { b: 1, sz: 20 }), run(`${s.label}, редакция от ${s.edition}: «${s.quote}» ${s.url}`, { sz: 20 })], { after: 40 })));
      if (i.limits) b.push(p([run('Когда это не дефект: ', { b: 1, sz: 20 }), run(i.limits, { sz: 20 })], { after: 40 }));
      b.push(p([run('Решение врача: ', { b: 1 }), run((i.status === 'ok' ? 'подтверждено' : i.status === 'no' ? 'отклонено' : 'не проверено') + (i.comment ? '. ' + i.comment : ''))], { before: 60 }));
    }
    if (d.gone && d.gone.length) {
      b.push(p(run('Больше не находятся после правки текста'), { style: 'Heading1' }));
      d.gone.forEach(g => b.push(p([run(g.title + '. ', { b: 1 }), run(g.quote ? '«' + g.quote + '». ' : '', { i: 1 }), run((g.status === 'ok' ? 'Было подтверждено.' : g.status === 'no' ? 'Было отклонено.' : '') + (g.comment ? ' ' + g.comment : ''))])));
    }
    if (d.acts && d.acts.length) {
      b.push(p(run('Нормативные акты'), { style: 'Heading1' }));
      b.push(p(run('Указана редакция, по которой сверены правила. Перед ссылкой в официальном документе проверьте действующую редакцию на adilet.zan.kz.', { sz: 21 })));
      d.acts.forEach(a => b.push(p(run(`${a.number} от ${a.date}. ${a.title}. Редакция от ${a.edition}. ${a.url}`, { sz: 21 }))));
    }
    return zip(JSZip, b.join(''), 'Предварительная проверка медицинской карты', 'Предварительная проверка, не экспертное заключение');
  }
  /** Текст карты как документ Word: по абзацу на строку, без изменений содержания. */
  const textDoc = (text, JSZip) => zip(JSZip, text.split('\n').map(l => p(run(l.replace(/\t/g, '    ')), { after: 0 })).join(''), 'Текст карты', '');
  return { build, textDoc, escapeXml: x };
}));
