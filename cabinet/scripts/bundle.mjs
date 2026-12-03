import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const manifestPath = new URL('../hoh-package.json', import.meta.url);
const entryPath = new URL('../dist/ui.js', import.meta.url);
const checkOnly = process.argv.includes('--check');
const [manifestText, bundle] = await Promise.all([
  readFile(manifestPath, 'utf8'),
  build({
    absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
    entryPoints: ['src/ui.ts'], outfile: 'dist/ui.js', bundle: true, format: 'esm',
    platform: 'browser', target: 'es2022', loader: { '.css': 'text', '.webp': 'dataurl' }, write: false,
  }),
]);
const entry = Buffer.from(bundle.outputFiles[0].contents);
const manifest = JSON.parse(manifestText);
if (manifest.ui?.entry !== 'dist/ui.js') {
  throw new Error('The manifest must point to dist/ui.js.');
}

const source = new TextDecoder('utf-8', { fatal: true }).decode(entry);
if (entry.length === 0 || entry.length > 1024 * 1024 || /\0|<!--|<\/script/i.test(source)) {
  throw new Error('The bundle does not meet the HoH page size or source constraints.');
}

const digest = `sha256:${createHash('sha256').update(entry).digest('hex')}`;
if (checkOnly) {
  if (!entry.equals(await readFile(entryPath))) {
    throw new Error('dist/ui.js differs from the current source. Run npm run build.');
  }
  if (manifest.digest !== digest) {
    throw new Error('The bundle digest does not match hoh-package.json. Rebuild the package.');
  }
} else {
  await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
  await writeFile(entryPath, entry);
  manifest.digest = digest;
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

console.log(`dist/ui.js: ${digest}`);
