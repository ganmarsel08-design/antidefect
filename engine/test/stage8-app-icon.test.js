// 05.12.2026 просьба владельца: у ярлыка «Антидефект» на рабочем столе был стандартный значок Edge.
// Проверка: значок есть в исходнике и в обеих собранных версиях (для врача и для коллег); в исходнике его нет, встроен как data:
// (CSP разрешает картинки только data:), PNG нужных размеров, политика безопасности не ослаблена.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const ENG = path.join(ROOT, 'engine');
const SRC = fs.readFileSync(path.join(ENG, 'expert.html'), 'utf8');
const BUILT = ['dist/antidefect-expert.html', 'dist/share/antidefect-test.html']
  .map(f => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
const CSP_NET = /default-src 'none'.*img-src data:; connect-src 'none'/;

function pngSize(buf) {
  assert.equal(buf.subarray(1, 4).toString('latin1'), 'PNG', 'не PNG');
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

test('файлы значка существуют и имеют заявленные размеры', () => {
  for (const [f, w] of [['favicon-32.png', 32], ['icon-192.png', 192], ['icon-512.png', 512],
    ['icon-maskable-512.png', 512], ['apple-touch-icon.png', 180]]) {
    assert.deepEqual(pngSize(fs.readFileSync(path.join(ENG, 'icons', f))), [w, w], f);
  }
  assert.match(fs.readFileSync(path.join(ENG, 'icons/icon.svg'), 'utf8'), /^<svg /);
});

test('исходник (engine/expert.html) не ссылается на файлы значка — CSP img-src data: их заблокировал бы', () => {
  // регрессия PR #66, первая версия: ссылки icons/*.png в исходнике давали ошибки CSP в браузерных сценариях
  assert.doesNotMatch(SRC, /rel="(?:icon|apple-touch-icon)"/);
  assert.doesNotMatch(SRC, /icons\//);
});

for (const [name, html] of BUILT) {
  test(`${name}: значок встроен как data: и совпадает с файлом, сеть по-прежнему запрещена`, () => {
    const links = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*sizes="(\d+)x\1"[^>]*href="([^"]+)"/g)];
    assert.equal(links.length, 4, 'ожидалось 4 ссылки на значок');
    for (const [, size, href] of links) {
      assert.ok(href.startsWith('data:image/png;base64,'), 'значок не встроен: ' + href.slice(0, 40));
      assert.deepEqual(pngSize(Buffer.from(href.split(',')[1], 'base64')), [+size, +size]);
    }
    const big = links.find(l => l[1] === '512')[2].split(',')[1];
    assert.equal(big, fs.readFileSync(path.join(ENG, 'icons/icon-512.png')).toString('base64'));
    assert.match(html, CSP_NET);
    assert.doesNotMatch(html, /href="icons\//);
    assert.doesNotMatch(html, /rel="manifest"/, 'манифест заблокирован CSP (default-src none) — не подключать без пересмотра политики');
  });
}

test('сборка без файла значка падает, а не выпускает страницу без значка', () => {
  const tool = fs.readFileSync(path.join(ENG, 'test/tools/build-standalone.js'), 'utf8');
  assert.match(tool, /значок не встроен/);
  for (const f of ['favicon-32.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) assert.ok(tool.includes(f), f);
});
