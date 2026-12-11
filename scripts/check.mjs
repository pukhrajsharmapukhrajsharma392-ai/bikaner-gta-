import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function walk(dir) {
  const entries = readdirSync(dir);
  const out = [];
  for (const name of entries) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...walk(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

// 1. Verify Hinglish policy (0 Devanagari script characters)
const scanTargets = [...walk(resolve(rootDir, 'src')), resolve(rootDir, 'index.html')];
const bundlePath = resolve(rootDir, 'dist/bundle.v3.js');
if (!existsSync(bundlePath) || statSync(bundlePath).size === 0) {
  console.error('Missing or empty dist/bundle.v3.js. Run "npm run build" first.');
  process.exit(1);
}
scanTargets.push(bundlePath);

let devanagariHits = 0;
for (const file of scanTargets) {
  const text = readFileSync(file, 'utf8');
  const matches = text.match(/[\u0900-\u097F]+/g);
  if (matches) {
    console.error(`Devanagari text detected in ${file}: ${matches.join(', ')}`);
    devanagariHits += matches.length;
  }
}
if (devanagariHits > 0) {
  console.error(`Hinglish audit failed: ${devanagariHits} Devanagari sequence(s) found.`);
  process.exit(1);
}
console.log('Hinglish audit passed: 0 Devanagari matches.');

// 2. Verify index.html references the active bundle file
const html = readFileSync(resolve(rootDir, 'index.html'), 'utf8');
if (!html.includes('src="dist/bundle.v3.js"')) {
  console.error('index.html does not reference dist/bundle.v3.js');
  process.exit(1);
}
console.log('Entrypoint audit passed: index.html -> dist/bundle.v3.js');

// 3. Run TypeScript check ignoring only external importmap CDN modules
const tscBin = resolve(rootDir, 'node_modules/typescript/bin/tsc');
const tscRes = spawnSync(process.execPath, [tscBin, '-p', resolve(rootDir, 'tsconfig.json')], {
  cwd: rootDir,
  encoding: 'utf8',
});

const rawLines = `${tscRes.stdout || ''}\n${tscRes.stderr || ''}`
  .split(/\r?\n/)
  .filter(Boolean);

const cdnImportRe = /Cannot find module '(three|three\/addons\/[^']+|@dimforge\/rapier3d-compat)'/;
const nonCdnErrors = rawLines.filter((line) => !cdnImportRe.test(line));

if (nonCdnErrors.length > 0) {
  console.error('TypeScript errors detected:');
  for (const line of nonCdnErrors) console.error(line);
  process.exit(1);
}
console.log('TypeScript check passed: 0 project errors.');
