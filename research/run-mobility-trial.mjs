import { build } from "esbuild";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
const root = resolve(import.meta.dirname, "..");
const scratch = await mkdtemp(resolve(tmpdir(), "lifepot-mobility-trial-"));
const bundle = resolve(scratch, "runner.mjs");
try {
  await build({ entryPoints: [resolve(root, "research/mobility-trial-entry.ts")], outfile: bundle, bundle: true, platform: "node", format: "esm" });
  await import(pathToFileURL(bundle));
} finally {
  await rm(scratch, { recursive: true, force: true });
}
