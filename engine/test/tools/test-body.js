// Этап 8 — поиск объявленного теста по названию и проверка, что в его теле есть настоящие утверждения (ревью к 233973b, блокер 4).
// Название в комментарии, строке или пустой тест не засчитываются.
'use strict';
const ASSERT = /\bassert(?:\.(?:equal|strictEqual|deepEqual|deepStrictEqual|ok|match|doesNotMatch|throws|doesNotThrow|notEqual|notStrictEqual|notDeepEqual|fail|rejects))\s*\(/g;
// Возвращает {line, body, asserts} для объявления верхнего уровня (или в цикле) test( … ), в заголовке которого есть имя; иначе null.
function findTest(src, name) {
  const L = src.split('\n');
  for (let i = 0; i < L.length; i++) {
    const m = /^(\s*)test\(/.exec(L[i]);
    if (!m || !L[i].includes(name)) continue;
    const close = m[1] + '});';
    let j = i + 1; while (j < L.length && L[j] !== close) j++;
    if (j >= L.length) continue;
    const body = L.slice(i + 1, j).filter(l => !/^\s*\/\//.test(l)).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
    const code = body.replace(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g, '""'); // строки не считаются кодом
    return { line: i + 1, body, asserts: (code.match(ASSERT) || []).length };
  }
  return null;
}
module.exports = { findTest };
