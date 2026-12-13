import { expect, test } from "@playwright/test";
import { createBondHabitat, stepBondHabitat } from "../src/game/bond-habitat";

const generation = 35;
const seed = 4;
const viewports = [
  { width: 390, height: 844, label: "phone" },
  { width: 1440, height: 1000, label: "desktop" },
] as const;

test("bond overview keeps resource geography legible without green grain competing with actors", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const measurements: Record<string, unknown> = {};

  let frame = createBondHabitat(seed, 'inherited', 'rich');
  for (let g = 0; g < generation; g++) frame = stepBondHabitat(frame);
  const occupied = Array.from(frame.world.occupied);
  const resources = Array.from(frame.world.resources);
  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/experiment/bonds");
    await page.getByLabel("Experiment seed").fill(String(seed));
    await page.getByRole("button", { name: "Restart with these settings" }).click();
    const step = page.getByRole("button", { name: "Step 1 generation" });
    for (let g = 0; g < generation; g++) await step.click();
    await expect(page.getByText(`Habitat · generation ${generation} / 180`, { exact: true })).toBeVisible();
    const board = page.getByRole("application", { name: /50 by 50 habitat board/ });
    await expect(board).toBeVisible();
    const population = Number((await board.evaluate(canvas => canvas.parentElement?.innerText.match(/(\d+) alive/)?.[1])) ?? 0);
    expect(population, "matched native world must contain organisms").toBeGreaterThan(1);

    expect(population).toBe(occupied.filter(Boolean).length);
    const pixels = await board.evaluate((node, { occupied, resources }) => {
      const c = node as HTMLCanvasElement;
      const { width, height, data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
      const cssWidth = c.getBoundingClientRect().width;
      const pad = Math.max(10, Math.min(20, cssWidth * .025)) * width / cssWidth;
      const pitch = (width - 2 * pad) / 50;
      const mean = (a: number[]) => a.reduce((x,y) => x+y, 0) / a.length;
      const actors = occupied.flatMap((v,i) => v ? [{x:i%50, y:Math.floor(i/50)}] : []);
      const low: number[] = [], high: number[] = [], grain: number[] = [];
      const green = (i: number) => data[i+1] - (data[i]+data[i+2])/2;
      // Compare food at known native cells. Exclude borders, living cells,
      // their bonds and highlights, not just colors similar to a sprite.
      for (let y=2; y<48; y++) for (let x=2; x<48; x++) {
        if (actors.some(a => Math.abs(a.x-x)<=3 && Math.abs(a.y-y)<=3)) continue;
        const i = 4*(Math.floor(pad+(y+.5)*pitch)*width + Math.floor(pad+(x+.5)*pitch));
        const stock = resources[y*50+x];
        if (stock < 155) low.push(green(i));
        if (stock > 196) high.push(green(i));
        grain.push(Math.abs(green(i)-green(i+4)));
      }
      // Test occupied sites separately: look for the dark sprite outline,
      // not arbitrary high-contrast edges anywhere on the map.
      const darkPixels = actors.map(a => {
        let count = 0;
        for (let y=Math.ceil(pad+a.y*pitch); y<pad+(a.y+1)*pitch; y++) {
          for (let x=Math.ceil(pad+a.x*pitch); x<pad+(a.x+1)*pitch; x++) {
            const i=4*(y*width+x);
            if (data[i+1]<150 && data[i]<145) count++;
          }
        }
        return count;
      });
      return {width, height, low:low.length, high:high.length, stockContrast:mean(high)-mean(low), grain:mean(grain), darkPixels};
    }, { occupied, resources });
    measurements[viewport.label] = {population, ...pixels};
    await testInfo.attach(viewport.label, {body: JSON.stringify(pixels), contentType:'application/json'});
    await board.screenshot({path:testInfo.outputPath(`overview-${viewport.label}.png`)});
    expect(pixels.low).toBeGreaterThan(100);
    expect(pixels.high).toBeGreaterThan(100);
    expect(pixels.stockContrast, 'rich and depleted regions must still differ').toBeGreaterThan(9);
    // Frozen Chromium control, same seed, generation and unoccupied samples on
    // the default renderer. The raster unit test also switches treatments live.
    const defaultGrain = viewport.width === 390 ? 9.0576 : 5.4964;
    expect(pixels.grain / defaultGrain, 'grain relative to the unfiltered baseline').toBeLessThan(.65);
    expect(Math.min(...pixels.darkPixels), 'sprite contrast at occupied cells').toBeGreaterThan(0);
  }
  await testInfo.attach('overview-measurements', {body:JSON.stringify(measurements), contentType:'application/json'});
  expect(errors).toEqual([]);
});
