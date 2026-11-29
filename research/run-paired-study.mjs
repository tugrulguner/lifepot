import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
const root=resolve(import.meta.dirname,'..'), outDir=resolve(process.argv[2]??'research-output');
const scratch=await mkdtemp(resolve(tmpdir(),'lifepot-study-')), bundle=resolve(scratch,'study.mjs');
await build({entryPoints:[resolve(root,'research/paired-study-v2-entry.ts')],outfile:bundle,bundle:true,platform:'node',format:'esm'});
try { process.argv[2]=outDir; await import(pathToFileURL(bundle)); }
finally { await rm(scratch,{recursive:true,force:true}); }
