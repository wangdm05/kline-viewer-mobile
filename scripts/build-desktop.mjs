import { execFileSync } from 'node:child_process';
import { readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { build } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
execFileSync(process.execPath, [resolve(root, 'node_modules/typescript/bin/tsc'), '-b'], { cwd: root, stdio: 'inherit' });
process.env.KLINE_DESKTOP = '1';
await build({ root, base: '/', build: { outDir: 'dist-desktop' } });
const manifest = JSON.parse(await readFile(resolve(root, 'dist-desktop/data/oi-full/index.json'), 'utf8'));
for (const month of manifest.months) await access(resolve(root, 'dist-desktop/data/oi-full', month.file));
console.log(`Desktop bundle includes ${manifest.months.length} months and ${manifest.rows} rows.`);
