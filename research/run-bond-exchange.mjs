// Run from the repository root. An optional path selects an alternate output file.
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = await mkdtemp(resolve(tmpdir(), 'lifepot-exchange-'));
try {
  const outfile = resolve(dir, 'panel.mjs');
  await build({ entryPoints:[resolve(import.meta.dirname, '../scripts/run-bond-exchange.ts')], bundle:true, platform:'node', format:'esm', outfile });
  await import(pathToFileURL(outfile).href);
} finally { await rm(dir, { recursive:true, force:true }); }
