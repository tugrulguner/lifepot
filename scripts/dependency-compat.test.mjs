import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";

const require = createRequire(import.meta.url);

const adapter = createRequire(require.resolve("@opennextjs/cloudflare"));
const builder = createRequire(adapter.resolve("@opennextjs/aws/build.js"));

test("the adapter and minifier resolve patched glob and Terser versions", () => {
  // Resolve from the consumers: the root copy need not be the one they load.
  const compressor = createRequire(builder.resolve("@node-minify/terser"));
  const glob = adapter("glob/package.json").version;
  const terser = compressor("terser/package.json").version;
  const [gm, gn, gp] = glob.split(".").map(Number);
  const [tm, tn, tp] = terser.split(".").map(Number);
  assert.ok(gm === 14 && (gn > 0 || (gn === 0 && gp >= 6)), `Expected patched glob 14.x, received ${glob}`);
  assert.ok(tm === 5 && (tn > 51 || (tn === 51 && tp >= 3)), `Expected patched Terser 5.x, received ${terser}`);
});

test("the OpenNext minifier expands wildcards and compresses both inputs", async t => {
  const { minify } = builder("@node-minify/core");
  const { terser } = builder("@node-minify/terser");
  const directory = await mkdtemp(join(tmpdir(), "lifepot-minifier-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, "input-a.js"), "globalThis.lifePotA = 6;");
  await writeFile(join(directory, "input-b.js"), "globalThis.lifePotB = 7;");
  const output = join(directory, "output.js");
  await minify({
    compressor: terser,
    input: join(directory, "input-*.js"),
    output,
  });
  // Evaluate only the generated output of the two trusted fixtures above.
  const context = {};
  runInNewContext(await readFile(output, "utf8"), context, { timeout: 1000 });
  assert.equal(context.lifePotA, 6);
  assert.equal(context.lifePotB, 7);
});