import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createN8aoEsbuildPlugin } from './esbuild_plugins.mjs';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tmpDir = resolve(rootDir, '.test-tmp');

mkdirSync(tmpDir, { recursive: true });

try {
  await build({
    entryPoints: [resolve(rootDir, 'tests/regression.test.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    external: ['node:*', 'three', 'three/addons/*'],
    plugins: [createN8aoEsbuildPlugin()],
    outfile: resolve(tmpDir, 'regression.test.mjs'),
  });

  const res = spawnSync(process.execPath, ['--test', resolve(tmpDir, 'regression.test.mjs')], {
    cwd: rootDir,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 1);
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}
