import { build } from 'esbuild';
import { mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createN8aoEsbuildPlugin } from './esbuild_plugins.mjs';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = resolve(rootDir, 'dist/bundle.v3.js');

mkdirSync(dirname(outFile), { recursive: true });

await build({
  entryPoints: [resolve(rootDir, 'src/main.ts')],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  external: ['three', 'three/addons/*', '@dimforge/rapier3d-compat'],
  plugins: [createN8aoEsbuildPlugin()],
  outfile: outFile,
});

const { size } = statSync(outFile);
console.log(`Built dist/bundle.v3.js (${size} bytes)`);
