import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const manifestPath = new URL('../hoh-package.json', import.meta.url);
const entryPath = new URL('../dist/ui.js', import.meta.url);
const [manifestText, entry] = await Promise.all([
  readFile(manifestPath, 'utf8'),
  readFile(entryPath),
]);

const manifest = JSON.parse(manifestText);
if (manifest.ui?.entry !== 'dist/ui.js') {
  throw new Error('The manifest must point to dist/ui.js.');
}

const source = new TextDecoder('utf-8', { fatal: true }).decode(entry);
if (entry.length === 0 || entry.length > 1024 * 1024 || /\0|<!--|<\/script/i.test(source)) {
  throw new Error('The bundle does not meet the HoH page size or source constraints.');
}

const digest = `sha256:${createHash('sha256').update(entry).digest('hex')}`;
if (process.argv.includes('--check')) {
  if (manifest.digest !== digest) {
    throw new Error('The bundle digest does not match hoh-package.json. Rebuild the package.');
  }
} else if (manifest.digest !== digest) {
  manifest.digest = digest;
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

console.log(`dist/ui.js: ${digest}`);
