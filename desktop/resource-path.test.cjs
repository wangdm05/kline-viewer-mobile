const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const { resolveResourcePath } = require('./resource-path.cjs');

test('bundled pages and monthly data resolve on Windows and POSIX', () => {
  for (const [paths, root] of [[path.posix, '/bundle/dist-desktop'], [path.win32, 'C:\\Program Files\\KlineViewer\\dist-desktop']]) {
    assert.equal(resolveResourcePath('app://viewer/', root, paths), paths.join(root, 'index.html'));
    assert.equal(resolveResourcePath('app://viewer/data/oi-full/2026-01.csv', root, paths), paths.join(root, 'data', 'oi-full', '2026-01.csv'));
  }
});

test('resource requests cannot read outside the bundle or use another origin', () => {
  const blocked = ['app://viewer/%2e%2e%2fpackage.json', 'app://viewer/%2e%2e%5cpackage.json', 'app://viewer/C:%2fWindows%2fwin.ini', 'app://viewer/%00', 'app://viewer/%zz', 'app://other/index.html', 'app://user@viewer/index.html', 'file:///etc/passwd', 'https://viewer/index.html'];
  for (const address of blocked) {
    assert.equal(resolveResourcePath(address, 'C:\\bundle', path.win32), null, address);
  }
});
