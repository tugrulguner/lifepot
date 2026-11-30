import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = await mkdtemp(resolve(tmpdir(), 'lifepot-bonds-'));
try {
  const path = resolve(dir, 'study.mjs');
  await build({entryPoints:[resolve(import.meta.dirname,'../scripts/run-bond-habitat.ts')],bundle:true,platform:'node',format:'esm',outfile:path});
  const { runBondHabitatTrial } = await import(pathToFileURL(path));
  await runBondHabitatTrial();
} finally { await rm(dir,{recursive:true,force:true}); }
