// СГЕНЕРИРОВАНО build-stage8eq.js из engine/test/stage7-case.test.js — НЕ РЕДАКТИРОВАТЬ. Отличия от оригинала — только TRANSFORMS (S8-1…S8-3, S8-5) и замены S8-4.
// Этап 7 — подтверждение врачом, журнал, сборка случая, сквозной путь «текст → движок», частичный анализ.
// Только синтетические данные.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const X = require('../extract/extract.js');
const CB = require('../case-builder.js');
const V = require('../expert-view.js');
const RulesEngine = require('../rules-engine.js');
const Derive = require('../derive.js');
const db = require('../../rules/pilot-rules.json');
const ed = require('../../rules/expert-decisions.json');
const DIR = path.join(__dirname, 'fixtures/stage8/eq');
const EX = JSON.parse(fs.readFileSync(path.join(DIR, 'stage7-extraction-gold.json'), 'utf8'));
const TE = JSON.parse(fs.readFileSync(path.join(DIR, 'stage7-engine-technical.json'), 'utf8'));
const env = { RulesEngine, Derive, db, expertDecisions: ed };
const TZ = '+05:00';
let tick = 0;
const now = () => new Date(Date.UTC(2026, 10, 20, 9, 0, tick++)).toISOString();
const session = h => CB.createSession({ extraction: X.extract(h.text, { tz: TZ, documentId: h.id }), actor: 'эксперт-тест', now });
const H = id => EX.histories.find(h => h.id === id);

/** Полная проверка «как врач»: критические — по одному, остальные — группой, динамика — выбор варианта. */
function reviewAll(s, pick) {
  for (const it of s.items) if (CB.needsChoice(it.candidate)) CB.choose(s, it.candidate.id, pick || 0);
  for (const it of s.items) if (it.candidate.critical && it.status === CB.STATUS.NEW) CB.confirm(s, it.candidate.id);
  for (const g of [...new Set(s.items.map(i => i.candidate.group))]) CB.confirmGroup(s, g);
}
const labels = v => v.rules.map(r => [r.rule_id, r.label]);

test('групповое подтверждение пропускает критические значения и поля с выбором', () => {
  const s = session(H('СИН-СЕП-01'));
  const r = CB.confirmGroup(s, 'Инфекция и антибактериальная терапия');
  const crit = s.items.filter(i => i.candidate.group === 'Инфекция и антибактериальная терапия' && i.candidate.critical);
  assert.ok(crit.length > 0);
  for (const it of crit) { assert.equal(it.status, CB.STATUS.NEW); assert.ok(r.skipped.includes(it.candidate.id)); }
  assert.ok(r.confirmed.length > 0);
  const j = s.journal.at(-1);
  assert.equal(j.action, 'групповое подтверждение');
  assert.deepEqual(j.candidate_ids, r.confirmed);
});

// S8-4: строки карты 1 заменены тестами stage8-s84-expert.test.js (fixtures/stage8/s84/test-map.json)

test('в движок передаются только подтверждённые и исправленные значения', () => {
  const s = session(H('СИН-СЕП-01'));
  const b0 = CB.build(s);
  assert.deepEqual(b0.case.data, { facility_utc_offset: TZ });
  assert.equal(b0.completeness.complete, false);
  assert.equal(b0.completeness.used, 0);
  CB.confirm(s, s.items.find(i => i.candidate.field === 'weight_kg').candidate.id);
  const b1 = CB.build(s);
  assert.deepEqual(Object.keys(b1.case.data).sort(), ['facility_utc_offset', 'weight_kg']);
});

// S8-4: строки карты 2 заменены тестами stage8-s84-expert.test.js (fixtures/stage8/s84/test-map.json)

test('карточки устаревают только после реальной правки: отпечаток данных меняется лишь при изменении передаваемых значений', () => {
  const s = session(H('СИН-РДС-01'));
  const fp0 = CB.fingerprint(CB.build(s));
  assert.equal(CB.fingerprint(CB.build(s)), fp0, 'повторная сборка без действий — не устарело');
  const id = s.items.find(i => i.candidate.field === 'cpap_pressure_cmh2o').candidate.id;
  CB.confirm(s, id);
  const fp1 = CB.fingerprint(CB.build(s));
  assert.notEqual(fp1, fp0);
  CB.edit(s, id, 6);
  assert.equal(CB.fingerprint(CB.build(s)), fp1, 'исправление на то же значение не меняет данные');
  CB.edit(s, id, 7);
  assert.notEqual(CB.fingerprint(CB.build(s)), fp1);
});

test('значение, внесённое врачом вручную: без фрагмента, источник «введено врачом», в журнале', () => {
  const s = session(H('СИН-СЕП-01'));
  const age = s.items.find(i => i.candidate.field === 'postnatal_age_days');
  CB.reject(s, age.candidate.id);
  CB.addManual(s, 'postnatal_age_days', 0, { reason: 'по дате рождения' });
  const b = CB.build(s);
  assert.equal(b.case.data.postnatal_age_days, 0);
  assert.equal(b.case.sources.postnatal_age_days.confidence, 'введено врачом');
  assert.equal(b.case.sources.postnatal_age_days.fragment, null);
  assert.equal(s.journal.at(-1).action, 'внесено врачом');
  assert.throws(() => CB.addManual(s, 'weight_kg', 1), /уже есть/);
});

// S8-4: строки карты 3, 4, 5, 6, 7, 8, 9, 10, 11 заменены тестами stage8-s84-expert.test.js (fixtures/stage8/s84/test-map.json)

// S8-4: строки карты 12 заменены тестами stage8-s84-expert.test.js (fixtures/stage8/s84/test-map.json)

// S8-4: строки карты 13 заменены тестами stage8-s84-expert.test.js (fixtures/stage8/s84/test-map.json)

// S8-4: строки карты 14 заменены тестами stage8-s84-expert.test.js (fixtures/stage8/s84/test-map.json)
