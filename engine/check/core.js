/*
 * Антидефект — логика экрана проверки без интерфейса: чтение файлов, решения врача, сохранённая работа, маскирование.
 * Ничего не хранит между картами: каждое состояние создаётся заново, общих переменных с данными пациента здесь нет.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CheckCore = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LIMIT = { fileBytes: 10 * 1024 * 1024, textChars: 1500000, workBytes: 20 * 1024 * 1024, comment: 2000, decisions: 5000 };
  class CheckError extends Error { constructor(code, message) { super(message); this.name = 'CheckError'; this.code = code; } }

  // ── Чтение файла ─────────────────────────────────────────────────────────────
  const starts = (b, ...sig) => sig.every((x, i) => b[i] === x);
  /** Что это за файл — по содержимому, а не по расширению. */
  function sniff(bytes) {
    const b = bytes;
    if (starts(b, 0x50, 0x4B, 0x03, 0x04) || starts(b, 0x50, 0x4B, 0x05, 0x06)) return 'zip';
    if (starts(b, 0x25, 0x50, 0x44, 0x46)) return 'pdf';
    if (starts(b, 0xD0, 0xCF, 0x11, 0xE0)) return 'ole';
    if (starts(b, 0x7B, 0x5C, 0x72, 0x74, 0x66)) return 'rtf';
    if (starts(b, 0xFF, 0xD8, 0xFF) || starts(b, 0x89, 0x50, 0x4E, 0x47)) return 'image';
    return 'text';
  }
  const REFUSE = {
    pdf: 'PDF программа не читает. Откройте файл, выделите весь текст (Ctrl+A), скопируйте и вставьте в поле ниже. Если это скан, нужна карта в электронном виде.',
    ole: 'Это старый формат Word (.doc). Откройте файл в Word и сохраните как .docx — или скопируйте текст и вставьте в поле ниже.',
    rtf: 'Это файл RTF. Откройте его в Word и сохраните как .docx — или скопируйте текст и вставьте в поле ниже.',
    image: 'Это изображение, а не текст. Нужна карта в электронном виде: .docx, .txt или скопированный текст.',
  };
  function decodeText(bytes) {
    const dec = (enc, b, fatal) => new TextDecoder(enc, { fatal: !!fatal }).decode(b);
    if (starts(bytes, 0xEF, 0xBB, 0xBF)) return dec('utf-8', bytes.subarray(3));
    if (starts(bytes, 0xFF, 0xFE)) return dec('utf-16le', bytes.subarray(2));
    if (starts(bytes, 0xFE, 0xFF)) return dec('utf-16be', bytes.subarray(2));
    try { return dec('utf-8', bytes, true); } catch (e) { return dec('windows-1251', bytes); }
  }
  const isHtml = s => /^\s*(?:<!doctype\s+html|<html[\s>]|<\?xml[^>]*>\s*<html)/i.test(s) || (/^\s*MIME-Version:/i.test(s) && /<html[\s>]/i.test(s));
  /** Единые переводы строк; управляющие и невидимые символы, ломающие поиск, убираются до проверки — цитаты берутся уже из этого текста. */
  function normalize(s) {
    return String(s).replace(/\r\n?/g, '\n').replace(/[\u2028\u2029\u0085]/g, '\n').replace(/\u00A0|\u202F|\u2007/g, ' ')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '');
  }
  /**
   * Файл → текст. deps: { readDocx, JSZip, htmlToText }.
   * Возвращает { text, warnings }; при отказе бросает CheckError с понятным сообщением.
   */
  async function readFile(bytes, deps) {
    if (!bytes || !bytes.length) throw new CheckError('EMPTY', 'Файл пустой.');
    if (bytes.length > LIMIT.fileBytes) throw new CheckError('TOO_LARGE', 'Файл больше 10 МБ. Сохраните карту без снимков и вложений.');
    const kind = sniff(bytes);
    if (REFUSE[kind]) throw new CheckError(kind.toUpperCase(), REFUSE[kind]);
    let text, warnings = [];
    if (kind === 'zip') {
      let r; try { r = await deps.readDocx(bytes, { JSZip: deps.JSZip }); } catch (e) { throw new CheckError(e.code || 'DOCX', e.name === 'DocxError' || e.code ? e.message : 'Файл повреждён или не является документом .docx.'); }
      text = r.text; warnings = r.warnings || [];
    } else {
      const raw = decodeText(bytes);
      if (isHtml(raw)) { if (/^\s*MIME-Version:/i.test(raw)) throw new CheckError('MHT', 'Это веб-архив. Откройте файл в Word и сохраните как .docx.'); text = deps.htmlToText(raw); } else text = raw;
    }
    return { text: checkText(text), warnings };
  }
  function checkText(t) {
    const text = normalize(t);
    if (!text.trim()) throw new CheckError('NO_TEXT', 'В документе нет текста. Возможно, это скан: нужна карта в электронном виде.');
    if (text.length > LIMIT.textChars) throw new CheckError('TOO_LONG', 'Текст слишком длинный. Проверяйте одну карту за раз.');
    const bad = (text.match(/\uFFFD/g) || []).length;
    if (bad > 20 && bad > text.length / 200) throw new CheckError('ENCODING', 'Не удалось определить кодировку текста. Откройте файл в Word и сохраните как .docx.');
    return text;
  }

  // ── Решения врача ────────────────────────────────────────────────────────────
  const STATUS = { ok: 'Подтверждено', no: 'Отклонено' };
  const squash = s => s.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  /**
   * Устойчивые ключи замечаний: правило + цитаты, без позиций. Правка другого места карты не сбрасывает решение врача,
   * а правка самой цитаты — сбрасывает, потому что решение относилось к прежнему тексту.
   */
  function keys(findings) {
    const seen = {};
    return findings.map(f => { const k = f.rule + '|' + f.evidence.map(e => squash(e.quote).slice(0, 160)).join('|'); seen[k] = (seen[k] || 0) + 1; return seen[k] > 1 ? k + '#' + seen[k] : k; });
  }
  /** Новое замечание с тем же правилом и другим текстом не наследует решение; исчезнувшие замечания с решением возвращаются отдельно. */
  function reconcile(findings, decisions) {
    const ks = keys(findings), set = new Set(ks);
    return { keys: ks, gone: Object.keys(decisions).filter(k => !set.has(k)).map(k => ({ key: k, ...decisions[k] })) };
  }

  // ── Сохранённая работа ───────────────────────────────────────────────────────
  const FORMAT = 'antidefect-check';
  function pack(state) {
    const decisions = {}; for (const [k, d] of Object.entries(state.decisions || {})) decisions[k] = { status: d.status || null, comment: d.comment || '', title: d.title || '', quote: d.quote || '' };
    return JSON.stringify({ format: FORMAT, v: 1, engine: state.engine, saved: state.saved, name: state.name || '', text: state.text, warnings: state.warnings || [], decisions }, null, 1);
  }
  const str = (x, max) => typeof x === 'string' ? x.slice(0, max) : '';
  /** Файл мог быть изменён кем угодно: берутся только ожидаемые поля. Замечания из файла не берутся никогда — они пересчитываются. */
  function unpack(json) {
    if (json.length > LIMIT.workBytes) throw new CheckError('WORK', 'Файл работы слишком большой.');
    let o; try { o = JSON.parse(json); } catch (e) { throw new CheckError('WORK', 'Это не файл сохранённой проверки.'); }
    if (!o || typeof o !== 'object' || o.format !== FORMAT || typeof o.text !== 'string') throw new CheckError('WORK', 'Это не файл сохранённой проверки.');
    if (o.v !== 1) throw new CheckError('WORK', 'Файл сохранён другой версией программы.');
    const decisions = Object.create(null); let n = 0;
    if (o.decisions && typeof o.decisions === 'object' && !Array.isArray(o.decisions)) for (const k of Object.keys(o.decisions)) {
      const d = o.decisions[k]; if (!d || typeof d !== 'object' || k.length > 4000 || ++n > LIMIT.decisions) continue;
      const status = d.status === 'ok' || d.status === 'no' ? d.status : null, comment = str(d.comment, LIMIT.comment);
      if (status || comment) decisions[k] = { status, comment, title: str(d.title, 300), quote: str(d.quote, 2000) };
    }
    return { text: checkText(o.text), name: str(o.name, 200), engine: str(o.engine, 40), saved: str(o.saved, 40), warnings: Array.isArray(o.warnings) ? o.warnings.filter(x => typeof x === 'string').slice(0, 50).map(x => x.slice(0, 300)) : [], decisions };
  }

  // ── Фильтры и счётчики ───────────────────────────────────────────────────────
  function filter(items, f) {
    return items.filter(x => (!f.status || f.status === 'all' || (f.status === 'todo' ? !x.status : x.status === f.status))
      && (!f.severity || x.f.severity === f.severity) && (!f.cls || x.f.cls === f.cls) && (!f.group || x.f.group === f.group));
  }
  function counts(items) {
    const c = { total: items.length, todo: 0, ok: 0, no: 0, high: 0, medium: 0, low: 0, cls: {}, group: {} };
    for (const x of items) { c[x.status || 'todo']++; c[x.f.severity]++; c.cls[x.f.cls] = (c.cls[x.f.cls] || 0) + 1; c.group[x.f.group] = (c.group[x.f.group] || 0) + 1; }
    return c;
  }
  const plural = (n, one, few, many) => { const a = n % 100, b = n % 10; return a > 10 && a < 15 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many; };

  // ── Маскирование для отчёта ──────────────────────────────────────────────────
  const U = 'A-ZА-ЯЁӘІҢҒҮҰҚӨҺ', L = 'a-zа-яёәіңғүұқөһ', W = `[${U}][${L}]+(?:-[${U}][${L}]+)?`, UP = `[${U}]{2,}(?:-[${U}]{2,})?`, NAME = `(?:${W}|${UP})`, INI = `[${U}]\\.[ \\t]?(?:[${U}]\\.)?`, SP = '[ \\t]+';
  const PATR = `(?:[${U}][${L}]+(?:ович|евич|ович|ич|овна|евна|ична|инична|улы|ұлы|кызы|қызы|овича|евича|овны|евны|овне|евне|овичу|евичу)|[${U}]+(?:ОВИЧ|ЕВИЧ|ОВНА|ЕВНА|УЛЫ|ҰЛЫ|КЫЗЫ|ҚЫЗЫ)|(?:улы|ұлы|кызы|қызы|уулу))`;
  const B = `(?<![${U}${L}\\d])`, E = `(?![${U}${L}])`;
  const ROLE = '(?:лечащ\\p{L}*\\s+|дежурн\\p{L}*\\s+)?(?:врач\\p{L}*(?:[\\s-]+(?!в\\s|на\\s|и\\s)[а-яё-]+){0,3}?|анестезиолог\\p{L}*|хирург\\p{L}*|оператор\\p{L}*|ассистент\\p{L}*|неонатолог\\p{L}*|педиатр\\p{L}*|акушер\\p{L}*(?:-гинеколог\\p{L}*)?|зав\\p{L}*\\.?\\s*отд\\p{L}*\\.?|заведующ\\p{L}*(?:\\s+отделени\\p{L}*)?|зам\\p{L}*\\.?(?:\\s+[а-яё.]+){0,4}|м/с|медсестр\\p{L}*|подпис\\p{L}*|дәрігер\\p{L}*|бөлімше\\s+меңгерушісі|меңгеруші\\p{L}*|мейіргер\\p{L}*)';
  const PERSON = '(?:Ф\\.?\\s?И\\.?\\s?О\\.?(?:\\s+(?:пациент\\p{L}*|больно\\p{L}*|реб[её]нка|матери|отца|врача))?|пациент(?:ка)?|больн(?:ой|ая)|реб[её]нок|новорожд[её]нн(?:ый|ая)|мать|отец|законный\\s+представитель|родильница|роженица|науқас\\p{L}*|пациенттің\\s+аты-жөні|аты-жөні|аты\\s+жөні|(?:Т\\.?А\\.?Ә\\.?)|анасы|әкесі|фамилия|тегі)';
  const TAG = { fio: '[ФИО]', iin: '[ИИН]', tel: '[телефон]', addr: '[адрес]', num: '[номер]', mail: '[почта]' };
  const STOP = /^(?:(?:Не|На|По|При|Из|От|До|Без|Лист|План|Через|Схватки|Мать|Отец|Дата|Асс|Аты|Опер|Время|Подпись)(?![а-яёәіңғүұқөһ])|Диагноз|Осмотр|Жалоб|Состояни|Анамнез|Врач|Пациент|Больн(?:ой|ая)|Сознание|Кожны|Общее|Рекоменд|Мужчин|Женщин|Мальчик|Девочка|Отделени|Палат|Зав(?:едующ|\.|$)|Хирург|Анестезиолог|Согласи|Реб[её]н|Доношенн|Недоношенн|Күні|Шағым|Туған|Түскен|Бөлімше|Меңгеруш|Дәрігер|Науқас|Тағайын|Дневник|Эпикриз|Назначен|Протокол|Операци|Объективн|Клиническ|Основн|Сопутств|Осложнен|Лечени|Обоснован|Консилиум|Консультац|Выписк|Поступ|Заключ|Результат|Лаборатор|Рентген|Температур|Наркоз|Бригада|Медсестр|Реаниматолог|Неонатолог|Педиатр|Кардиолог|Терапевт|Невролог|Акушер|Анест)/i;
  const FAM = /(?:[оеё]в|[иы]н|[оеё]ва|[иы]на|ск(?:ий|ая|ого|ой|ому|им)|цк(?:ий|ая|ого|ой)|[оеё]в(?:ой|ым|у|е)|[иы]н(?:ой|ым|у|е)|енко|чук|швили|дзе|ян)$/u;
  /** Участки текста, похожие на личные данные. Автоматика неполная — об этом сказано в отчёте и рядом с настройкой. */
  function maskSpans(text) {
    const out = [], surnames = new Set();
    const put = (s, e, kind) => { if (e <= s || out.some(o => s < o.e && e > o.s)) return false; out.push({ s, e, tag: TAG[kind] }); return true; };
    const each = (src, flags, fn) => { for (const m of text.matchAll(new RegExp(src, flags))) fn(m); };
    const surname = w => { let x = (w || '').replace(/[.\s]/g, ''); if (x === x.toUpperCase()) x = x.slice(0, 1) + x.slice(1).toLowerCase(); if (x.length >= 4 && !STOP.test(x)) surnames.add(x); };
    each('(?<!\\d)\\d{12}(?!\\d)', 'g', m => put(m.index, m.index + 12, 'iin'));
    each('(?<!\\d)(?:\\+?7|8)[\\s(-]*\\d{3}[\\s)-]*\\d{3}[\\s-]*\\d{2}[\\s-]*\\d{2}(?!\\d)', 'g', m => put(m.index, m.index + m[0].length, 'tel'));
    each('[\\w.+-]+@[\\w-]+\\.[\\w.-]+\\w', 'g', m => put(m.index, m.index + m[0].length, 'mail'));
    each('((?:истори\\p{L}*\\s+(?:болезни|родов|развития)|(?:медицинск\\p{L}*\\s+)?карт\\p{L}*(?:\\s+(?:стационарн\\p{L}*|пациент\\p{L}*|больн\\p{L}*))*|ИБ|ИР|науқастың\\s+(?:\\p{L}+\\s+)?карта\\p{L}*|ауру\\s+тарихы)\\s*(?:(?:№|N|No\\.?|нөмірі\\s*[:|]?|номер\\s*[:|]?)\\s*(?=[\\p{L}\\d])|(?=\\d)))([\\p{L}\\d][\\p{L}\\d/-]*)', 'giu', m => { const s = m.index + m[1].length; put(s, s + m[2].length, 'num'); });
    each('((?:адрес\\p{L}*(?:\\s+(?:проживания|регистрации|прописки))?|место\\s+жительства|прожива\\p{L}*(?:\\s+по\\s+адресу)?|мекен-?жайы|тұрғылықты\\s+жері)\\s*[:–-]?\\s*)([^\\n;|]{3,160}?)(?=\\s*(?:[;|\\n]|(?<!(?:^|[^\\p{L}])(?:ул|г|мкр|мкрн|пр|просп|д|кв|обл|пос|с|п|р|к|көш|қ|а))\\.\\s+[А-ЯӘІҢҒҮҰҚӨҺ][а-яәіңғүұқөһ]{3,}|\\.?$|,?\\s*(?:тел|ИИН|ЖСН)))', 'gimu', m => { const s = m.index + m[1].length; put(s, s + m[2].length, 'addr'); });
    const take = (m, grp) => { const s = m.index + m[0].length - grp.length; if (STOP.test(grp)) return;
      const cap = /^(?:[A-ZА-ЯЁӘІҢҒҮҰҚӨҺ]{2,}[ \t]+)+(?=[A-ZА-ЯЁӘІҢҒҮҰҚӨҺ][a-zа-яёәіңғүұқөһ])/u.exec(grp); if (cap) { put(s + cap[0].length, s + grp.length, 'fio'); surname(grp.slice(cap[0].length).split(/\s+/)[0]); return; } // «ОРИТ Иванов И.И.»
      put(s, s + grp.length, 'fio'); grp.split(/\s+/).forEach((w, i) => { if (i === 0 || /[а-яё]{4}/i.test(w)) surname(w); }); };
    // «ФИО: …», «Врач …», «Пациент …»
    const PR = `${NAME}(?:${SP}${NAME}){0,2}(?:${SP}(?:улы|ұлы|кызы|қызы))?(?:${SP}${INI})?|${INI}[ \\t]?${NAME}`;
    for (const [src, need] of [[PERSON, '[ \\t]*([:|–-]?)[ \\t]*'], [ROLE, '[ \\t]*([:|–-]?)[ \\t]*']]) each(`(?<![\\p{L}])${ci(src)}${need}(${PR})${E}`, 'gu', m => {
      const v = m[2], one = !/\s|\./.test(v.trim()); if (!m[1] && (one ? !FAM.test(v) : !/[a-zа-яёәіңғүұқөһ]/u.test(v))) return; // «пациент Через…», «НАУҚАСТЫҢ МЕДИЦИНАЛЫҚ КАРТАСЫ»
      if (one && !new RegExp(`^${W}$`, 'u').test(v)) return; // «Врач ОАРИТ»
      if (one && !FAM.test(v) && !/^(?:ф|фамилия|тегі|аты|т\.?\s?а)/iu.test(m[0])) return; // «Ребёнок: Крупный»
      take(m, v);
    });
    each(`${B}${NAME}${SP}${NAME}${SP}${PATR}${E}`, 'gu', m => take(m, m[0]));
    each(`${B}${NAME}${SP}${NAME}(?:${SP}${NAME})?(?=[ \\t]*[,;(]?[ \\t]*(?:муж|жен|м\\.|ж\\.|\\d{1,2}[ \\t]*(?:лет|год|г\\.|жас)|\\d{2}\\.\\d{2}\\.\\d{4}[ \\t]*(?:г\\.?[ \\t]*р|года рожд)))`, 'gu', m => take(m, m[0]));
    each(`${B}${W}${SP}${W}${SP}${INI}${E}`, 'gu', m => { if (!/^[A-Za-z]/.test(m[0])) take(m, m[0]); });
    each(`${B}${W}${SP}${INI}${E}`, 'gu', m => { if (!STOP.test(m[0]) && !/^(?:Hb|Rh|Vit|Str|Staph|Kl|Ps)/.test(m[0]) && !/^[A-Za-z]/.test(m[0])) take(m, m[0]); });
    each(`${B}[${U}]\\.[ \\t]?[${U}]\\.[ \\t]?${W}${E}`, 'gu', m => { const w = m[0].split(/[.\s]+/).pop(); if (!STOP.test(w) && put(m.index, m.index + m[0].length, 'fio')) surname(w); });
    // та же фамилия в другом месте карты и в другом падеже
    for (const n of surnames) { const stem = n.replace(/(?:ий|ый|ой|ая|яя|а|я)$/u, ''); if (stem.length < 4) continue;
      each(`${B}${stem.replace(/[-]/g, '\\-')}(?:а|у|ы|ой|ом|ым|е|ю|ой|ого|ому|ий|ый|ая|ую|ның|дың|тың)?(?:${SP}${INI})?${E}`, 'gu', m => put(m.index, m.index + m[0].length, 'fio')); }
    return out.sort((a, b) => a.s - b.s);
  }
  /** Регистронезависимое начало слова без флага i: иначе имена перестают отличаться от обычных слов. */
  function ci(src) { return src.replace(/\\p\{L\}|\\.|[а-яёәіңғүұқөһ]/gu, (c, i, all) => { if (c.length > 1 || (all[i - 1] === '-' && all[i - 2] === 'а') || all[i + 1] === '-' && /[яё]/.test(all[i + 2] || '')) return c; if (inClass(all, i)) return c; return '[' + c + c.toUpperCase() + ']'; }); }
  const inClass = (s, i) => { const o = s.lastIndexOf('[', i), c = s.lastIndexOf(']', i); return o > c; };
  function maskRange(text, spans, s, e) { let r = '', p = s; for (const m of spans) { if (m.e <= s || m.s >= e) continue; r += text.slice(p, Math.max(p, m.s)) + m.tag; p = Math.max(p, Math.min(e, m.e)); } return r + text.slice(p, e); }
  /** Тексты замечаний тоже могут содержать имя из карты: заменяются найденные в карте значения. */
  function maskLoose(s, text, spans) {
    const vals = [...new Set(spans.map(m => [text.slice(m.s, m.e), m.tag]).filter(x => x[0].length >= 4).map(x => JSON.stringify(x)))].map(x => JSON.parse(x)).sort((a, b) => b[0].length - a[0].length);
    for (const [v, tag] of vals) if (s.includes(v)) s = s.split(v).join(tag); return s;
  }

  // ── Очистка служебных нулей (сохранено из версии 3.1) ────────────────────────
  /** Удаляет только пустые служебные поля («Трансфузия: 0»). «Диурез: 0» и «Стул: 0» — клинические данные, их не трогает. */
  function cleanZeros(t) {
    let n = 0; const one = /(^|[\s;,])(?:Трансфузия|Операционная|Внутривенно|Зонд|Дренаж\s*\d*)\s*:\s*0(?:[.,]0+)?(?:\s*мл)?(?![\d.,]*\d)(?=\s*(?:[;,]|$))/gim;
    const r = t.split('\n').map(line => { let k = 0; const x = line.replace(one, (m, p) => { k++; return p; }); if (!k) return line; n += k; const y = x.replace(/(?:\s*[;,]\s*)+$/, '').replace(/^\s*[;,]\s*/, '').replace(/([;,])(?:\s*[;,])+/g, '$1').trimEnd(); return y.trim() ? y : null; }).filter(x => x !== null).join('\n');
    return { text: r, n };
  }

  return { LIMIT, CheckError, STATUS, sniff, decodeText, isHtml, normalize, checkText, readFile, keys, reconcile, pack, unpack, filter, counts, plural, maskSpans, maskRange, maskLoose, cleanZeros };
}));
