import { test, expect } from "@playwright/test";

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test.describe(`native movement with ${reducedMotion}`, () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion });
    test("the subject leads the camera on a real move, not a stationary meal", async ({ page }) => {
      await page.goto("/experiment/bonds");
      const tap = (name: string) => page.getByRole("button", { name, exact: true }).tap();
      await page.getByLabel("Experiment seed").fill("4");
      await tap("Restart with these settings");
      await tap("Start habitat");
      await tap("Compare family histories");
      await page.getByLabel("First difference outcome").selectOption("births");
      await tap("Find first difference");
      await tap("Follow marked newborn #4");
      const board = page.locator("figure canvas").nth(1);
      await expect(board).toHaveAccessibleName(/generation 12, comparison cell 2454/);
      // The unchanged arm feeds at rest (13), moves north (14), then feeds at rest (15).
      // Sample the actual gold ring in tile units, not coordinates from the label.
      const samples = await board.evaluate(async node => {
        const c = node as HTMLCanvasElement, ctx = c.getContext("2d")!;
        const rows: number[][] = [];
        const start = performance.now();
        while (performance.now() - start < 6500) {
          await new Promise(requestAnimationFrame);
          const generation = Number(c.ariaLabel?.match(/generation (\d+)/)?.[1]);
          if (generation >= 16) break;
          if (generation < 13) continue;
          const data = ctx.getImageData(0, 0, c.width, c.height).data;
          let sum = 0, n = 0;
          for (let i = 0; i < data.length; i += 4) {
            if (data[i] === 255 && data[i+1] === 218 && data[i+2] === 94) {
              sum += Math.floor(i / 4 / c.width); n++;
            }
          }
          if (n) rows.push([generation, sum / n / c.height * 5]);
        }
        return rows;
      });
      for (const tick of [13, 14, 15]) {
        const ys = samples.filter(([g]) => g === tick).map(([, y]) => y);
        expect(ys.length).toBeGreaterThan(1);
        if (tick === 14 && reducedMotion === "no-preference") {
          expect(Math.min(...ys), "the ring must travel north before the camera catches up").toBeLessThan(1.85);
          expect(ys.some(y => y > 1.85 && y < 2.35)).toBe(true);
        } else expect(Math.min(...ys)).toBeGreaterThan(2.35);
        expect(ys.at(-1)).toBeCloseTo(2.5, 0);
      }
      expect((await board.boundingBox())!.width).toBeGreaterThan(210);
    });
  });
}

test("the vacated native site refills without a phantom organism", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/experiment/bonds");
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await page.getByLabel("Experiment seed").fill("4");
  await click("Restart with these settings");
  await click("Start habitat");
  await click("Compare family histories");
  await page.getByLabel("First difference outcome").selectOption("births");
  await click("Find first difference");
  await click("Follow this newborn");
  await click("Pause newborn follow");
  const board = page.locator("figure canvas").nth(1);
  const generation = async () => Number((await board.getAttribute("aria-label"))!.match(/generation (\d+)/)?.[1]);
  const sample = async (g: number, y: number) => {
    for (let t = await generation(); t < g; t++) await click("Advance both 1 generation");
    expect(await generation()).toBe(g);
    return board.evaluate((node, row) => {
      const canvas = node as HTMLCanvasElement;
      const pitch = canvas.width / 5;
      const data = canvas.getContext("2d")!.getImageData(2*pitch, row*pitch, pitch, pitch).data;
      let grains = 0, gold = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i], data[i+1], data[i+2]];
        if (r < 60 && g > 90 && g - b > 25 && g - r > 60) grains++;
        if (r === 255 && g === 218 && b === 94) gold++;
      }
      return { grains, gold };
    }, y);
  };
  // Seed 4, native stock 128 at 2404; site 2454 is empty of food at 13,
  // then unoccupied with stock 3 and 15 before #8 is born there at 19.
  const rich = await sample(13, 1), empty = await sample(13, 2);
  const early = await sample(14, 3), later = await sample(18, 3);
  expect(early.gold + later.gold).toBe(0);
  expect(empty.gold).toBeGreaterThan(30);
  expect(early.grains).toBeGreaterThan(0);
  expect(later.grains).toBeGreaterThan(early.grains);
  expect(rich.grains).toBeGreaterThan(later.grains);
});
