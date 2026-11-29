const path = require('node:path');

function resolveResourcePath(address, root, paths = path) {
  try {
    const url = new URL(address);
    if (url.protocol !== 'app:' || url.host !== 'viewer' || url.username || url.password) return null;
    const name = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    if (name.includes('\\') || name.includes('\0')) return null;
    const file = paths.resolve(root, name);
    const relative = paths.relative(root, file);
    if (!relative || relative.startsWith('..') || paths.isAbsolute(relative)) return null;
    return file;
  } catch {
    return null;
  }
}

module.exports = { resolveResourcePath };
