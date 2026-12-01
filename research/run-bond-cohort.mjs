import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir=await mkdtemp(resolve(tmpdir(),'lifepot-bond-cohort-'));
try {
  const path=resolve(dir,'run.mjs');
  await build({entryPoints:[resolve(import.meta.dirname,'../scripts/run-bond-cohort.ts')],bundle:true,platform:'node',format:'esm',outfile:path});
  const {runBondCohort}=await import(pathToFileURL(path));
  await runBondCohort();
} finally { await rm(dir,{recursive:true,force:true}); }
