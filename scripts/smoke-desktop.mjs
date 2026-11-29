import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { _electron } from 'playwright';

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const profile = await mkdtemp(join(tmpdir(), 'kline-desktop-smoke-'));
const output = resolve(root, 'releases/windows');
await mkdir(output, { recursive: true });
const packaged = Boolean(process.env.KLINE_DESKTOP_EXECUTABLE);
const executablePath = packaged ? resolve(process.env.KLINE_DESKTOP_EXECUTABLE) : require('electron');
const environment = { ...process.env, KLINE_VIEWER_PROFILE: profile };
delete environment.ELECTRON_RUN_AS_NODE;
let running;
const errors = [];

async function launch() {
  running = await _electron.launch({ executablePath, args: [...(packaged ? [] : [root]), '--disable-gpu'], env: environment, timeout: 60000 });
  const page = await running.firstWindow();
  page.on('pageerror', error => errors.push(error.message));
  // Reload while offline: all HTML, scripts, workers and history must be bundled.
  await running.context().setOffline(true);
  await page.reload();
  await page.getByRole('status').filter({ hasText: /内置 OI_Full/ }).waitFor({ timeout: 60000 });
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined');
  assert.equal(new URL(page.url()).protocol, 'app:');
  assert.ok(await page.getByTestId('minute-chart').locator('canvas').count() > 0);
  return page;
}

try {
  let page = await launch();
  await page.getByRole('button', { name: '矩形打标', exact: true }).click();
  await page.getByRole('textbox', { name: '标注标题', exact: true }).fill('Windows 持久化测试');
  const chart = page.getByTestId('minute-chart');
  const box = await chart.boundingBox();
  assert.ok(box && box.width > 300 && box.height > 100);
  await chart.click({ position: { x: box.width * 0.25, y: box.height * 0.25 } });
  await chart.click({ position: { x: box.width * 0.65, y: box.height * 0.65 } });
  await page.getByText(/已保存\s+1\s+条/).waitFor();
  await page.getByRole('button', { name: '收起实时数据面板', exact: true }).click();
  await running.close();
  running = undefined;

  page = await launch();
  await page.getByRole('button', { name: '展开实时数据面板', exact: true }).waitFor();
  await page.getByText(/已保存\s+1\s+条/).waitFor();
  await page.screenshot({ path: join(output, 'windows-app-preview.png'), fullPage: true });
  await page.getByRole('button', { name: '展开实时数据面板', exact: true }).click();
  const csv = join(profile, 'windows-smoke.csv');
  await writeFile(csv, 'datetime,open,high,low,close,volume,position\n2025-01-02 09:00:00,100,104,98,102,2,88\n2025-01-02 09:01:00,102,105,101,104,3,90\n');
  await page.locator('input[type="file"]').setInputFiles(csv);
  await page.getByRole('status').filter({ hasText: '上传文件：windows-smoke.csv' }).waitFor();
  const panel = await page.locator('#realtime-data-content').innerText();
  assert.match(panel, /成交量\s+3/);
  assert.match(panel, /持仓量\s+90/);
  assert.deepEqual(errors, []);
  const report = { platform: process.platform, architecture: process.arch, packaged, offlineHistory: true, csvWorkerImport: true, drawingPersistedAfterRestart: true, collapsedPanelPersistedAfterRestart: true };
  await writeFile(join(output, 'windows-smoke-result.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
} finally {
  if (running) await running.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
