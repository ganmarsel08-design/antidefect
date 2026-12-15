// Антидефект — этап 8. Механическая эквивалентность тестов этапа 7 (ревью ChatGPT к a0b2681, docs/stage8/ci-jobs-proposal.md).
//
// 1) Эталон этапа 8 уровня 1 = эталон этапа 7 + ТОЛЬКО перечисленные изменения CHANGES (S8-1, S8-2): значение переносится
//    в «не извлекается» с причиной. Уровни 2–3 строятся НЕИЗМЕНЁННЫМ генератором этапа 7 (build-stage7-gold.js),
//    которому подменяется только каталог эталона (через vm-обёртку fs), — та же логика, что у этапа 7.
// 2) Копии stage7-extract/case/review.test.js → stage8eq-*.test.js с ТОЛЬКО перечисленными преобразованиями TRANSFORMS.
//    Каждое преобразование: ID, файл, точный исходный фрагмент, точная замена, ожидаемое число вхождений.
//    Любое отличие числа вхождений — ошибка генератора; другие изменения невозможны.
//    S8-4 здесь НЕ трогается: никакого автоподтверждения времени (ревью к a0b2681, п. 2).
// Запуск: node engine/test/tools/build-stage8eq.js [--check]
// Только синтетические данные.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..', '..');
const S7 = path.join(ROOT, 'engine/test/fixtures/stage7');
const EQ = path.join(ROOT, 'engine/test/fixtures/stage8/eq');
const TESTDIR = path.join(ROOT, 'engine/test');

const CHANGES = [
  { id: 'S8-1', history: 'СИН-СЕП-01', field: 'sample_site', why: 'S8-1: «из периферической вены» не доказывает забор из отдельной вены (контракт 0.8)' },
  { id: 'S8-2', history: 'СИН-СЕП-03', field: 'immunoglobulin_given', why: 'S8-2: «назначен» не доказывает введение иммуноглобулина (контракт 0.8)' },
  { id: 'S8-5', history: 'СИН-НЭК-03', field: 'antibiotics_started', why: 'S8-5: перечень препаратов без глагола начала/введения не доказывает начало курса; извлекается только abx_regimen (контракт 0.8)' },
];

const P7 = "'fixtures/stage7", P8 = "'fixtures/stage8/eq";
const TRANSFORMS = [
  { id: 'S8:путь', file: 'stage7-extract.test.js', from: P7, to: P8, count: 1 },
  { id: 'S8:путь', file: 'stage7-case.test.js', from: P7, to: P8, count: 1 },
  { id: 'S8:путь', file: 'stage7-review.test.js', from: P7, to: P8, count: 2 },
  { id: 'S8:счёт', file: 'stage7-extract.test.js', from: 'assert.equal(EX.histories.reduce((a, h) => a + h.items.length, 0), 249);', to: 'assert.equal(EX.histories.reduce((a, h) => a + h.items.length, 0), 246);', count: 1 },
  { id: 'S8:счёт', file: 'stage7-extract.test.js', from: 'assert.equal(EX.counts.approved_v02_values, 246);', to: 'assert.equal(EX.counts.approved_v02_values, 243);', count: 1 },
  { id: 'S8:счёт', file: 'stage7-extract.test.js', from: 'assert.equal(ok, 249);\n  assert.equal(absent, 39);', to: 'assert.equal(ok, 246);\n  assert.equal(absent, 42);', count: 1 },
  { id: 'S8:счёт', file: 'stage7-review.test.js', from: 'assert.equal(EX.histories.reduce((a, h) => a + h.items.length, 0), 249);', to: 'assert.equal(EX.histories.reduce((a, h) => a + h.items.length, 0), 246);', count: 1 },
  { id: 'S8:счёт', file: 'stage7-review.test.js', from: 'assert.equal(k.length, 79);', to: 'assert.equal(k.length, 78);', count: 1 }, // S8-5: в СИН-НЭК-03 RDS-008 уходит из показываемых (79 → 78 ключевых исходов)
  { id: 'S8-3', file: 'stage7-extract.test.js',
    from: "assert.ok(!r3.has('gentamicin_dose_mg'), 'без «(N мг/кг)» запись назначения не разбирается частично');",
    to: "assert.equal(r3.get('gentamicin_dose_mg').value, 7.6, 'S8-3: доза в мг с явной единицей извлекается; доза на кг по массе из другой записи не вычисляется');", count: 1 },
];
const ALLOWED_IDS = new Set(['S8:путь', 'S8:счёт', 'S8-3']);

// S8-4 (контракт 0.8): 18 тестов этапа 7 в case/review падают, потому что без явного подтверждения времени записи «Завершить» и
// выгрузка закрыты. В копии stage8eq они заменяются (удаляются целыми блоками) тестами S8-4 — по карте fixtures/stage8/s84/test-map.json.
// Блоки находятся по названиям из карты; каждая запись фиксирует строки оригинала и sha256 удаляемого текста (манифест хранит то же независимо).
const crypto = require('crypto');
const S84_MAP = JSON.parse(fs.readFileSync(path.join(TESTDIR, 'fixtures/stage8/s84/test-map.json'), 'utf8'));
function s84Replacements() {
  const out = [];
  for (const f of ['stage7-case.test.js', 'stage7-review.test.js']) {
    const rows = S84_MAP.rows.filter(r => r.src[0] === f.replace('stage7-', 'stage8eq-'));
    const lines = fs.readFileSync(path.join(TESTDIR, f), 'utf8').split('\n');
    const blocks = new Map();
    for (const r of rows) {
      const loop = r.src[1].startsWith('сквозной путь');
      const starts = loop
        ? lines.map((l, i) => (/^for \(const h of EX\.histories\) \{$/.test(l) && lines[i + 1].startsWith('  test(`сквозной путь ')) ? i : -1).filter(i => i >= 0)
        : lines.map((l, i) => (l.startsWith("test('" + r.src[1]) ? i : -1)).filter(i => i >= 0);
      if (starts.length !== 1) throw new Error(`${f}: «${r.src[1]}» найдено блоков ${starts.length}, нужен один`);
      const st = starts[0], close = loop ? '}' : '});';
      let en = st + 1; while (en < lines.length && lines[en] !== close) { if (lines[en] !== '' && !/^\s/.test(lines[en]) && !lines[en].startsWith('//')) throw new Error(`${f}: блок «${r.src[1]}» прерван строкой ${en + 1}`); en++; }
      if (en >= lines.length) throw new Error(`${f}: нет конца блока «${r.src[1]}»`);
      const b = blocks.get(st) || { file: f, start_line: st + 1, end_line: en + 1, rows: [] };
      b.rows.push(r.n); blocks.set(st, b);
    }
    for (const b of [...blocks.values()].sort((x, y) => x.start_line - y.start_line)) {
      const text = lines.slice(b.start_line - 1, b.end_line).join('\n');
      out.push({ file: b.file, start_line: b.start_line, end_line: b.end_line, sha256: crypto.createHash('sha256').update(text).digest('hex'), rows: b.rows.sort((x, y) => x - y),
        replacement: `// S8-4: строки карты ${b.rows.join(', ')} заменены тестами stage8-s84-expert.test.js (fixtures/stage8/s84/test-map.json)` });
    }
  }
  return out;
}
const S84_REPLACEMENTS = s84Replacements();
const HEADER = f => `// СГЕНЕРИРОВАНО build-stage8eq.js из engine/test/${f} — НЕ РЕДАКТИРОВАТЬ. Отличия от оригинала — только TRANSFORMS (S8-1…S8-3, S8-5) и замены S8-4.\n`;

function stage8Gold() {
  const EX = JSON.parse(fs.readFileSync(path.join(S7, 'stage7-extraction-gold.json'), 'utf8'));
  const out = JSON.parse(JSON.stringify(EX));
  out.schema = EX.schema + '+stage8eq';
  out.note = 'Эталон этапа 8 для проверки эквивалентности: эталон этапа 7 без изменений, кроме stage8_changes. Не редактировать вручную.';
  out.stage8_changes = [];
  let removedApproved = 0;
  for (const c of CHANGES) {
    const h = out.histories.find(x => x.id === c.history); if (!h) throw new Error('нет истории ' + c.history);
    const i = h.items.findIndex(x => x.field === c.field); if (i < 0) throw new Error('нет значения ' + c.history + ' ' + c.field);
    const [it] = h.items.splice(i, 1);
    if (h.absent.some(a => a.f === c.field)) throw new Error('уже в «не извлекается»: ' + c.field);
    h.absent.push({ f: c.field, why: c.why });
    if (!EX.corrections.some(k => k.history === c.history && k.field === c.field)) removedApproved++;
    out.stage8_changes.push({ id: c.id, history: c.history, field: c.field, stage7_value: it.value, stage7_fragments: it.fragments, change: 'перенесено в «не извлекается»', why: c.why });
  }
  out.counts = { values: EX.counts.values - CHANGES.length, approved_v02_values: EX.counts.approved_v02_values - removedApproved };
  return out;
}

// Уровни 2–3: неизменённый build-stage7-gold.js, у которого подменён только каталог эталона.
function stage8Levels23(gold) {
  const src = fs.readFileSync(path.join(ROOT, 'engine/test/tools/build-stage7-gold.js'), 'utf8');
  const written = {};
  const goldText = JSON.stringify(gold);
  const fsShim = {
    readFileSync: (p, enc) => { if (path.resolve(p) === path.join(S7, 'stage7-extraction-gold.json')) return goldText; return fs.readFileSync(p, enc); },
    writeFileSync: (p, s) => { written[path.basename(p)] = s; },
    existsSync: () => false,
  };
  const req = m => (m === 'fs' ? fsShim : require(m.startsWith('.') ? path.join(ROOT, 'engine/test/tools', m) : m));
  const ctx = { require: req, __dirname: path.join(ROOT, 'engine/test/tools'), __filename: path.join(ROOT, 'engine/test/tools/build-stage7-gold.js'),
    process: { argv: ['node', 'build-stage7-gold.js'], exit: c => { throw new Error('build-stage7-gold: exit ' + c); } }, console: { log() {}, error() {} }, JSON, Object, String, Array, Set, Map };
  vm.runInNewContext(src, ctx, { filename: 'build-stage7-gold.js' });
  return written;
}

function transformFile(f) {
  let s = fs.readFileSync(path.join(TESTDIR, f), 'utf8');
  { // замены S8-4 — с конца файла, чтобы номера строк оригинала не сдвигались
    const rs = S84_REPLACEMENTS.filter(x => x.file === f).sort((a, b) => b.start_line - a.start_line);
    if (rs.length) { const L = s.split('\n'); for (const r of rs) L.splice(r.start_line - 1, r.end_line - r.start_line + 1, r.replacement); s = L.join('\n'); }
  }
  for (const t of TRANSFORMS.filter(x => x.file === f)) {
    if (!ALLOWED_IDS.has(t.id)) throw new Error('недопустимое преобразование ' + t.id);
    const n = s.split(t.from).length - 1;
    if (n !== t.count) throw new Error(`${f}: «${t.id}» найдено ${n} вхождений, ожидалось ${t.count}`);
    s = s.split(t.from).join(t.to);
  }
  return HEADER(f) + s;
}

function build() {
  const gold = stage8Gold();
  const l23 = stage8Levels23(gold);
  const files = {
    [path.join(EQ, 'stage7-extraction-gold.json')]: JSON.stringify(gold, null, 1) + '\n',
    [path.join(EQ, 'stage7-engine-technical.json')]: l23['stage7-engine-technical.json'],
    [path.join(EQ, 'stage7-clinical-assessment-template.json')]: l23['stage7-clinical-assessment-template.json'],
  };
  for (const f of ['stage7-extract.test.js', 'stage7-case.test.js', 'stage7-review.test.js']) files[path.join(TESTDIR, f.replace('stage7-', 'stage8eq-'))] = transformFile(f);
  for (const [p, s] of Object.entries(files)) if (typeof s !== 'string') throw new Error('не построено: ' + p);
  return files;
}
module.exports = { build, TRANSFORMS, CHANGES, S84_REPLACEMENTS, transformFile, stage8Gold };

if (require.main === module) {
  const files = build();
  const check = process.argv.includes('--check');
  let diff = 0;
  // самопроверка стража: --check против копии выходных файлов в другом каталоге (только чтение)
  const alt = check && process.env.STAGE8EQ_CHECK_ROOT ? path.resolve(process.env.STAGE8EQ_CHECK_ROOT) : null;
  for (const [p0, s] of Object.entries(files)) {
    const p = alt ? path.join(alt, path.relative(ROOT, p0)) : p0;
    if (check) { if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== s) { diff++; console.error('отличается:', path.relative(ROOT, p0)); } }
    else { fs.mkdirSync(path.dirname(p0), { recursive: true }); fs.writeFileSync(p0, s); }
  }
  if (check) { if (diff) process.exit(1); console.log('stage8eq: эталон этапа 8 и копии тестов совпадают с генератором'); }
  else console.log('записано:', Object.keys(files).map(p => path.relative(ROOT, p)).join(', '));
}
