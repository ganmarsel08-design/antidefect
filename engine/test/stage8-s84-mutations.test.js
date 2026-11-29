// Этап 8, S8-4: мутации классов проверок. В ВРЕМЕННОЙ копии движка портится одна проверка (цитата, время, основание, поэлементность,
// явное подтверждение), после чего набор S8-4 (expert + analogs + export-expert) ОБЯЗАН покраснеть. Исходные файлы не меняются.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const SUITE = ['stage8-s84-expert.test.js', 'stage8-s84-analogs.test.js', 'stage8-s84-export-expert.test.js'];
const MUTATIONS = [
  { id: 'M1 цитата не проверяется по тексту', file: 'engine/test/tools/s84-expert-driver.js', from: "if (!h.text.includes(a.event_quote)) return", to: "if (false) return" },
  { id: 'M2 цитата не привязана к элементу', file: 'engine/test/tools/s84-expert-driver.js', from: "if (!frag || !(frag.includes(a.event_quote) || a.event_quote.includes(frag))) return", to: "if (false) return" },
  { id: 'M3 основание в действии не проверяется', file: 'engine/test/tools/s84-expert-driver.js', from: "if (typeof a.basis !== 'string' || !a.basis.trim()) return", to: "if (false) return" },
  { id: 'M4 время действия не сверяется со временем элемента', file: 'engine/test/tools/s84-expert-driver.js', from: "if (a.event_time && at && a.event_time !== at) return", to: "if (false) return" },
  { id: 'M5 движок: явное подтверждение времени не требуется', file: 'engine/case-builder.js', from: "if (RISKY(basis) && !(opts && opts.timeIsEvent === true))", to: "if (false)" },
  { id: 'M6 движок: основание не требуется (одиночное время)', file: 'engine/case-builder.js', from: "if (RISKY(basis) && !reasonOf(opts.basisReason)) throw", to: "if (false) throw" },
  { id: 'M7 движок: элемент списка не требует подтверждения', file: 'engine/case-builder.js', from: "if (!g || g.timeIsEvent !== true) throw", to: "if (false) throw" },
  { id: 'M8 движок: время элемента не сверяется', file: 'engine/case-builder.js', from: "подтверждён как время события');\n      if (g.at !== e.at) throw", to: "подтверждён как время события');\n      if (false) throw" },
  { id: 'M8b движок: время отклонённого/исключённого элемента не сверяется', file: 'engine/case-builder.js', from: "if (!e) throw new Error(where + ': ' + c.field + ': элемент '", to: "if (false) throw new Error(where + ': ' + c.field + ': элемент '" },
  { id: 'M9 движок: основание элемента списка не требуется', file: 'engine/case-builder.js', from: "if (!r) throw new Error(where + ': ' + c.field + ', элемент №' + (e.index + 1) + ': не указано основание');", to: "" },
];
function copyTree() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's84mut-'));
  for (const d of ['engine', 'rules']) fs.cpSync(path.join(ROOT, d), path.join(dir, d), { recursive: true, filter: s => !/node_modules|\.git/.test(s) });
  return dir;
}
function runSuite(dir) {
  const env = Object.assign({}, process.env); delete env.NODE_TEST_CONTEXT;
  const r = cp.spawnSync(process.execPath, ['--test', ...SUITE.map(f => path.join(dir, 'engine/test', f))], { env, encoding: 'utf8', timeout: 240000 });
  return r.status;
}
test('мутации: каждая испорченная проверка делает набор S8-4 красным; без мутации — зелёный', { timeout: 900000 }, () => {
  const base = copyTree();
  assert.equal(runSuite(base), 0, 'набор зелёный без мутации');
  for (const m of MUTATIONS) {
    const f = path.join(base, m.file), orig = fs.readFileSync(f, 'utf8');
    assert.equal(orig.split(m.from).length - 1, 1, m.id + ': место мутации существует ровно один раз');
    fs.writeFileSync(f, orig.replace(m.from, () => m.to));
    const st = runSuite(base);
    fs.writeFileSync(f, orig);
    assert.notEqual(st, 0, m.id + ': набор S8-4 обязан краснеть');
  }
});
