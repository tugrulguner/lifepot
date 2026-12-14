import { expect, test } from "@playwright/test";

for (const phone of [false, true]) {
  test.describe(`bond habitat startup · ${phone ? "touch" : "keyboard"}`, () => {
    test.use({
      viewport: phone ? { width: 375, height: 667 } : { width: 1440, height: 1000 },
      hasTouch: phone, isMobile: phone, reducedMotion: phone ? "reduce" : "no-preference",
    });
    test("the first available controls apply the chosen seed even on a slow load", async ({ page }, testInfo) => {
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      let release!: () => void;
      const held = new Promise<void>(resolve => { release = resolve; });
      let chunks = 0;
      await page.route("**/_next/static/**/*.js*", async route => {
        chunks++;
        await held;
        await route.continue();
      });
      const seed = page.getByLabel("Experiment seed");
      const restart = page.getByRole("button", { name: "Restart with these settings" });
      const start = page.getByRole("button", { name: "Start habitat" });
      const board = page.locator('canvas[role="application"]');
      const loading = page.getByText("Preparing habitat…", { exact: true });
      const running = page.getByText("Running settings", { exact: true }).locator("..");
      const pending = page.getByText("Pending settings", { exact: true }).locator("..");
      let initialBoard;
      try {
        await page.goto("/experiment/bonds", { waitUntil: "commit" });
        await expect(seed).toBeVisible();
        await expect.poll(() => chunks).toBeGreaterThan(0);
        await page.screenshot({ path: testInfo.outputPath("before-ready.png") });
        expect(await seed.isEditable(), "seed must not accept edits before its handler is ready").toBe(false);
        await expect(start).toBeDisabled();
        await expect(restart).toBeDisabled();
        await expect(page.locator("button:enabled, input:enabled, select:enabled")).toHaveCount(0);
        await expect(loading).toBeInViewport({ ratio: 1 });
        initialBoard = await board.boundingBox();
        for (const target of [seed, start, board]) {
          await target.evaluate(node => node.focus());
          await expect(target).not.toBeFocused();
        }
        await expect(page.getByRole("link", { name: /LifePot home/ })).toHaveAttribute("href", "/");
      } finally {
        release();
      }
      // No navigation wait or arbitrary delay: take the earliest editable frame.
      await seed.fill("4");
      await expect(loading).toHaveCount(0);
      await expect(pending).toContainText("seed 4 · unapplied");
      await expect(running).toContainText("seed 1847");
      const currentBoard = await board.boundingBox();
      const center = await board.evaluate(canvas => {
        const rect = canvas.getBoundingClientRect();
        const card = canvas.closest("div")!.parentElement!.getBoundingClientRect();
        return (rect.left + rect.right - card.left - card.right) / 2;
      });
      expect(Math.abs(center), "center the loading lens and the live board").toBeLessThan(1);
      expect(currentBoard!.x).toBeCloseTo(initialBoard!.x, 0);
      expect(currentBoard!.width).toBeCloseTo(initialBoard!.width, 0);
      expect(currentBoard!.height).toBeCloseTo(initialBoard!.height, 0);
      if (phone) await restart.tap(); else await restart.press("Enter");
      await expect(running).toContainText("inherited · rich · seed 4");
      await expect(pending).toContainText("seed 4 · same");
      if (phone) await start.tap(); else await start.press("Space");
      await expect(page.getByRole("button", { name: "Pause habitat" })).toBeVisible();
      await expect(page.getByRole("region", { name: "Observed mutation" })).toBeVisible();
      await expect(seed).toHaveValue("4");
      await expect(running).toContainText("inherited · rich · seed 4");
      expect(errors).toEqual([]);
    });
  });
}

test("a failed script download leaves a keyboard retry that opens a paused habitat", async ({ page }) => {
  const scripts = "**/_next/static/**/*.js*";
  let failed = 0;
  await page.route(scripts, route => {
    failed++;
    return route.abort("failed");
  });
  await page.goto("/experiment/bonds");
  expect(failed).toBeGreaterThan(0);
  const seed = page.getByLabel("Experiment seed");
  const retry = page.getByRole("link", { name: "Reload habitat" });
  await expect(seed).toBeDisabled();
  await expect(retry).toBeVisible();
  await page.getByRole("link", { name: /LifePot home/ }).focus();
  await page.keyboard.press("Tab");
  await expect(retry).toBeFocused();

  await page.unroute(scripts);
  const original = page.url();
  const [navigation] = await Promise.all([
    page.waitForEvent("request", request => request.isNavigationRequest() && request.frame() === page.mainFrame()),
    page.keyboard.press("Enter"),
  ]);
  expect(navigation.url()).toBe(original);
  await expect(seed).toBeEditable();
  await expect(retry).toHaveCount(0);
  await expect(page.getByText("Habitat · generation 0 / 180", { exact: true })).toBeVisible();
  await expect(page.getByText("Paused", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Step 1 generation" }).click();
  await expect(page.getByText("Habitat · generation 1 / 180", { exact: true })).toBeVisible();
});

test.describe("without scripting", () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 375, height: 667 } });
  test("explains how to play rather than promising a load that cannot finish", async ({ page }) => {
    await page.goto("/experiment/bonds");
    // Text selectors skip <noscript>; check the browser-rendered status instead.
    const fallback = page.locator("main noscript");
    await expect(fallback).toBeVisible();
    await expect(fallback).toHaveText("Enable JavaScript to play.", { useInnerText: true });
    await expect(page.getByText("Preparing habitat…", { exact: true })).not.toBeVisible();
    await expect(page.getByRole("link", { name: "Reload habitat", includeHidden: true })).toBeHidden();
    await expect(page.getByLabel("Experiment seed")).toBeDisabled();
    await expect(page.getByRole("link", { name: /LifePot home/ })).toBeVisible();
  });
});
