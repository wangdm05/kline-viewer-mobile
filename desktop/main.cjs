const { app, BrowserWindow, Menu, dialog, net, protocol, session, shell } = require('electron');
const { mkdirSync, statSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { resolveResourcePath } = require('./resource-path.cjs');

const productName = 'K线查看器';
const home = 'app://viewer/';
app.setName(productName);
// A separate profile is useful for automated checks and independent workspaces.
if (process.env.KLINE_VIEWER_PROFILE) {
  mkdirSync(process.env.KLINE_VIEWER_PROFILE, { recursive: true });
  app.setPath('userData', process.env.KLINE_VIEWER_PROFILE);
}
protocol.registerSchemesAsPrivileged([{
  scheme: 'app',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
}]);

const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
let mainWindow;

function createWindow() {
  const window = new BrowserWindow({
    title: `${productName} ${app.getVersion()}`,
    width: 1440,
    height: 960,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#f6f7fb',
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  mainWindow = window;
  window.once('ready-to-show', () => window.show());
  window.on('page-title-updated', event => event.preventDefault());
  window.on('closed', () => { mainWindow = undefined; });
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(home)) event.preventDefault();
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const target = new URL(url);
      if (target.protocol === 'https:' && (target.hostname === 'tradingview.com' || target.hostname.endsWith('.tradingview.com'))) {
        void shell.openExternal(url);
      }
    } catch { /* Invalid external links stay closed. */ }
    return { action: 'deny' };
  });
  void window.loadURL(home);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.whenReady().then(() => {
    const root = path.join(app.getAppPath(), 'dist-desktop');
    protocol.handle('app', async request => {
      const file = resolveResourcePath(request.url, root);
      if (!file || !['GET', 'HEAD'].includes(request.method)) return new Response('Not found', { status: 404 });
      try {
        if (!statSync(file).isFile()) return new Response('Not found', { status: 404 });
        const response = await net.fetch(pathToFileURL(file).href);
        const headers = new Headers(response.headers);
        headers.set('Content-Security-Policy', csp);
        return new Response(request.method === 'HEAD' ? null : response.body, { status: response.status, headers });
      } catch {
        return new Response('Not found', { status: 404 });
      }
    });
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: '文件', submenu: [{ role: 'quit', label: '退出' }] },
      { label: '编辑', submenu: [{ role: 'undo', label: '撤销' }, { role: 'redo', label: '重做' }, { type: 'separator' }, { role: 'cut', label: '剪切' }, { role: 'copy', label: '复制' }, { role: 'paste', label: '粘贴' }, { role: 'selectAll', label: '全选' }] },
      { label: '查看', submenu: [{ role: 'reload', label: '重新加载' }, { role: 'resetZoom', label: '恢复界面大小' }, { role: 'zoomIn', label: '放大界面' }, { role: 'zoomOut', label: '缩小界面' }, { type: 'separator' }, { role: 'togglefullscreen', label: '全屏' }] },
      { label: '帮助', submenu: [{ label: '关于K线查看器', click: () => dialog.showMessageBox(mainWindow, { type: 'info', title: productName, message: `${productName} ${app.getVersion()}`, detail: '历史行情查看、CSV 导入与图表打标。\n内置数据：2013-03-26 至 2026-01-30。' }) }] },
    ]));
    createWindow();
  }).catch(error => {
    console.error(error);
    app.exit(1);
  });
  app.on('window-all-closed', () => app.quit());
}
