// Сборка базы правил протоколов вне пилота (rules/ext-rules.json) и перечня протоколов (rules/protocols-catalog.json).
// Источники: rules/ext/catalog.js, rules/ext/protocols/*.js (определения правил), registry/protocols-registry.json.
// Пилотная база rules/pilot-rules.json не затрагивается (заморожена тестом stage7-gold).
// Цитаты — дословно из текста протокола базы neo-pro (data/protocols.json), хэш текста совпадает с реестром (text_sha256).
// Запуск: node rules/build/build-ext.js [--check] [--neo-pro <путь к neo-pro/data/protocols.json>]
//   --check    — сравнить с файлами в репозитории (сборка воспроизводима)
//   --neo-pro  — дополнительно проверить, что каждая цитата есть в тексте протокола (нормализация пробелов как в verify_rules.py)
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..', '..');
const rd = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
// как rules/verify_rules.py: маркеры списков → пробел, пробелы схлопываются
const BULLETS = /[•●▪◦·]/g;
const norm = s => s.replace(BULLETS, ' ').replace(/\s+/g, ' ').trim();
const sha = s => crypto.createHash('sha256').update(norm(s), 'utf8').digest('hex');

function build() {
  const REG = rd('registry/protocols-registry.json');
  const reg = Object.fromEntries(REG.protocols.map(p => [p.id, p]));
  const CAT = require(path.join(ROOT, 'rules/ext/catalog.js'));
  const dir = path.join(ROOT, 'rules/ext/protocols');
  // каталога может не быть (git не хранит пустые каталоги) — тогда правил вне пилота нет
  const defs = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort().map(f => require(path.join(dir, f))) : [];
  const byProt = Object.fromEntries(defs.map(d => [d.protocol, d]));
  const PILOT = rd('rules/pilot-rules.json');

  const catalog = {
    generated_by: 'rules/build/build-ext.js',
    note: 'Перечень протоколов РК для выбора на экране 1. Пометка редакции техническая; статус «действует» ставит только эксперт.',
    groups: CAT.groups.map(([id, name]) => ({ id, name })),
    protocols: CAT.protocols.map(c => {
      const r = reg[c.id]; if (!r) throw new Error('нет в реестре: ' + c.id);
      const d = byProt[c.id];
      const newer = c.newer ? reg[c.newer] : null; if (c.newer && !newer) throw new Error('нет в реестре: ' + c.newer);
      const db = c.db || (d ? 'ext' : null);
      return {
        id: c.id, value: c.value, label: c.label, group: c.group,
        approval: { no: r.approval.no, date: r.approval.date_iso },
        registry_status: r.registry_status,
        edition_note: newer ? `в реестре есть более новая редакция №${newer.approval.no} от ${newer.approval.date_iso}; её текста в базе нет — правила по ней не подключены` : (c.edition_note || null),
        rules_db: db,
        no_rules_reason: (d || db === 'pilot') ? null : (c.no_rules_reason || null),
        prefix: c.prefix || (d ? d.prefix : null),
        rules_count: db === 'pilot' ? PILOT.rules.filter(x => x.protocol === (c.id === 'nek' ? 'nek' : c.id)).length : d ? d.rules.length : 0,
      };
    }),
  };

  const protocols = {}, dictionary = {}, rules = [];
  for (const d of defs) {
    const r = reg[d.protocol]; if (!r) throw new Error('нет в реестре: ' + d.protocol);
    if (!CAT.protocols.some(c => c.id === d.protocol)) throw new Error('нет в перечне: ' + d.protocol);
    protocols[d.protocol] = { protocol_id: d.protocol, doc_id: r.doc_id, title: r.official_title || r.name_in_base,
      edition: { approval_no: r.approval.no, approval_date: r.approval.date_iso, approval_body: r.approval.body },
      text_source: { base: 'neo-pro data/protocols.json', text_sha256: r.text_sha256, pages: 'в базе текста нет номеров страниц — раздел указан, страницу сверить по PDF' },
      registry_status: r.registry_status };
    for (const [k, v] of Object.entries(d.data_dictionary || {})) {
      if (dictionary[k] && JSON.stringify(dictionary[k]) !== JSON.stringify(v)) throw new Error('поле словаря определено по-разному: ' + k);
      if (PILOT.data_dictionary[k]) throw new Error('поле уже есть в пилотной базе, его нельзя переопределять: ' + k);
      dictionary[k] = v;
    }
    for (const x of d.rules) {
      if (!x.rule_id.startsWith(d.prefix + '-')) throw new Error('префикс правила: ' + x.rule_id);
      // форма, которую ждёт движок: условие применимости и проверка (или части с проверкой и условием в {description, condition})
      if (!x.applicability || !x.applicability.condition) throw new Error(x.rule_id + ': нет applicability.condition');
      if (!x.requirement.check && !(x.requirement.parts || []).length) throw new Error(x.rule_id + ': нет проверки');
      for (const p of x.requirement.parts || []) if (!p.check || (p.applicability && !p.applicability.condition)) throw new Error(x.rule_id + '/' + p.part_id + ': часть без check или applicability.condition');
      if (!x.source.quotes.length || !x.required_data.length) throw new Error(x.rule_id + ': нет цитаты или required_data');
      rules.push(Object.assign({ rule_id: x.rule_id, protocol: d.protocol, doc_id: r.doc_id }, x, {
        source: { section: x.source.section, quotes: x.source.quotes.map(q => ({ page: null, section: q.section || x.source.section, text: q.text, sha256: sha(q.text) })) },
        status: 'кандидат, ожидает экспертного подтверждения', expert_confirmation: null,
      }));
    }
  }
  const db = {
    schema_version: 'rules-0.3', name: 'База правил протоколов РК вне пилота (неонатология)', created: '2026-12-04',
    status: 'кандидат, ожидает экспертного подтверждения', authenticated: false,
    authentication: 'база не подписана; ни одно правило не подтверждено экспертом',
    policy: PILOT.policy, protocols, data_dictionary: dictionary, protocol_conflicts: [], rules,
  };
  return { catalog, db };
}

function verifyQuotes(db, neoPath) {
  const items = JSON.parse(fs.readFileSync(neoPath, 'utf8')).items;
  const text = Object.fromEntries(items.map(x => [x.id, x.sections.map(s => s.t).join('')]));
  const errs = [];
  for (const [id, p] of Object.entries(db.protocols)) {
    if (!text[id]) { errs.push(id + ': нет текста'); continue; }
    if (crypto.createHash('sha256').update(text[id]).digest('hex') !== p.text_source.text_sha256) errs.push(id + ': текст протокола не совпадает с реестром');
  }
  for (const r of db.rules) for (const q of r.source.quotes) if (!norm(text[r.protocol] || '').includes(norm(q.text))) errs.push(`${r.rule_id}: цитата не найдена в тексте: «${q.text.slice(0, 60)}…»`);
  return errs;
}

if (require.main === module) {
  const { catalog, db } = build();
  const out = { 'rules/protocols-catalog.json': JSON.stringify(catalog, null, 1) + '\n', 'rules/ext-rules.json': JSON.stringify(db, null, 1) + '\n' };
  const ni = process.argv.indexOf('--neo-pro');
  if (ni > 0) { const e = verifyQuotes(db, process.argv[ni + 1]); if (e.length) { console.error(e.join('\n')); process.exit(1); } console.log('цитаты найдены в тексте протоколов:', db.rules.reduce((n, r) => n + r.source.quotes.length, 0)); }
  if (process.argv.includes('--check')) {
    let bad = 0; for (const [f, s] of Object.entries(out)) if (!fs.existsSync(path.join(ROOT, f)) || fs.readFileSync(path.join(ROOT, f), 'utf8') !== s) { console.error(f + ' устарел — запустите node rules/build/build-ext.js'); bad++; }
    if (bad) process.exit(1); console.log('rules/ext-rules.json и rules/protocols-catalog.json актуальны');
  } else { for (const [f, s] of Object.entries(out)) fs.writeFileSync(path.join(ROOT, f), s); console.log('записано: протоколов', catalog.protocols.length, 'правил', db.rules.length); }
}
module.exports = { build, verifyQuotes, sha, norm };
