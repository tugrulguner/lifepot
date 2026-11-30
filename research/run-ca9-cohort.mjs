import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const repository = resolve(import.meta.dirname, '..');
const outputDirectory = resolve(process.argv[2] ?? 'research-output/ca9-cohort');
const temporaryDirectory = await mkdtemp(resolve(tmpdir(), 'ca9-cohort-'));
const bundle = resolve(temporaryDirectory, 'study.mjs');
try {
  await build({ entryPoints: [resolve(repository, 'research/ca9-cohort-entry.ts')], outfile: bundle, bundle: true, platform: 'node', format: 'esm' });
  process.argv[2] = outputDirectory;
  await import(pathToFileURL(bundle).href);
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
