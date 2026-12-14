# Dependency security and Worker compatibility

Use Node.js 22.19.0 or later in the 22.x line for the locked toolchain.
Qualify Next.js **16.4.6** with `@opennextjs/cloudflare` **1.21.0** and
Wrangler **4.173.1**. A prepared page alone does not prove that Next's
`preview-props.json` manifest loads on dynamic Worker requests.

## Narrow build-tool override

The adapter now uses glob 14.x directly (patched from 14.0.6) and selects
`@opennextjs/aws@4.3.0`. The builder uses `@node-minify/core@10.5.0`, whose
utilities expand wildcards via fast-glob. The former glob 10.x override for
core 9.0.2 no longer applies.

`@node-minify/terser@10.5.0` pins Terser **5.46.0**. This is affected by
[GHSA-6jpm-p5cq-9q44](https://github.com/advisories/GHSA-6jpm-p5cq-9q44).
The npm override replaces that exact pin **only for this parent version**
with `^5.51.3` (locked to **5.51.4**). This intentionally departs from the
original pin within Terser 5, rather than forcing an incompatible minifier
major onto the builder. Remove the override when the builder's supported
compressor resolves a patched Terser natively. Recheck both the resolved
versions and wildcard compression of the trusted fixtures in
`scripts/dependency-compat.test.mjs` on each upgrade.

## Other dependency paths

The lock updates DOMPurify through PostHog, cross-spawn through lint and
build tools, and minimatch through the adapter's glob and typescript-eslint.
Wrangler brings a newer Miniflare; both Miniflare and jsdom resolve ws 8.23.1.
These are dependency updates, not evidence of an exploit in a running game.
Recheck the full lock and GitHub alerts at release time.

## Required checks

```sh
npm ci
node --test scripts/dependency-compat.test.mjs
npm test
npm run lint
npm run typecheck
npm run build:cloudflare
npm run test:cloudflare
npm audit
```

The default built-Worker gate includes `e2e/worker-runtime.spec.ts`: real missing
page/download 404s and malformed judge/player-proposal/reflection 400s. These
requests are rejected before provider invocation. They must run on the actual
Worker, not only Next's development server. `npm run test:cloudflare -- --all`
runs the complete built-Worker matrix, including prepared-delivery contracts.
