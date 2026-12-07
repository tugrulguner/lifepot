import { test, expect } from "@playwright/test";

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 1000 }]) {
  test(`mutation family follows native playback at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
    await page.goto("/experiment/bonds");
    await expect(page.getByRole("heading", { name: "Bond habitat" })).toBeVisible();
    await page.getByLabel("Experiment seed").fill("4");
    await page.getByRole("button", { name: "Restart with these settings" }).click();

    await page.evaluate(() => window.scrollTo(0, 0));
    const board = page.getByRole("application", { name: /50 by 50 habitat board/ });
    await expect(board).toBeInViewport();
    await expect(page.getByRole("button", { name: "Start habitat" })).toBeVisible();
    await page.getByRole("button", { name: "Start habitat" }).click();
    const birth = page.getByRole("region", { name: "Observed mutation" });
    await expect(birth).toBeVisible({ timeout: 20_000 });
    await expect(birth).toContainText(/HISTORICAL OBSERVATION/i);
    await expect(birth).toContainText(/parent/i);
    await expect(birth).toContainText(/daughter/i);
    await expect(board).toHaveAttribute("data-mutation-daughter-id", /\d+/);
    const eventGeneration = Number((await birth.locator("span").first().innerText()).match(/GENERATION (\d+)/i)?.[1]);
    expect(eventGeneration).toBeGreaterThan(0);
    await expect(board).toHaveAttribute("data-mutation-daughter-id", "", { timeout: 6_000 });
    await expect(page.getByRole("button", { name: "Pause habitat" })).toBeVisible();
    await page.getByRole("button", { name: "Pause habitat" }).click();
    await expect(page.getByRole("button", { name: "Resume habitat" })).toBeVisible();
    const pausedBoard = await board.evaluate(node => {
      const canvas = node as HTMLCanvasElement;
      const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
      let ink = 0, checksum = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] !== 0 || pixels[i + 1] !== 0 || pixels[i + 2] !== 0 || pixels[i + 3] !== 0) ink++;
        checksum = (checksum * 31 + pixels[i] * 3 + pixels[i + 1] * 5 + pixels[i + 2] * 7 + pixels[i + 3]) >>> 0;
      }
      return { width: canvas.width, height: canvas.height, ink, checksum };
    });
    await page.screenshot({ path: testInfo.outputPath(`mutation-playback-${viewport.width}.png`) });

    await page.getByRole("button", { name: "Compare family histories" }).click();
    const comparison = page.getByRole("region", { name: "Paired family histories" });
    await expect(comparison).toBeVisible();
    await expect(page.getByRole("button", { name: "Return to habitat" })).toBeFocused();
    await expect(page.getByRole("button", { name: "Restart with these settings" })).toHaveCount(0);
    const pausedGenerationText = await comparison.getByText(/Habitat paused at generation \d+/).innerText();
    const pausedGeneration = Number(pausedGenerationText.match(/\d+/)?.[0]);
    expect(pausedGeneration).toBeGreaterThan(eventGeneration);
    await expect(comparison).toContainText("Observed change");
    await expect(comparison).toContainText("Parent value instead");
    await expect(comparison).toContainText("living descendants");
    await expect(comparison).toContainText(/Daughter #\d+ is (?:living|no longer living)/i);
    const canvases = comparison.locator('figure canvas');
    const links = await canvases.evaluateAll(nodes => nodes.map(node => {
      const c = node as HTMLCanvasElement, rgba = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < rgba.length; i += 4) if (rgba[i] === 220 && rgba[i+1] === 139 && rgba[i+2] === 36) n++;
      return n;
    }));
    // Seed 4: the actual attachment draw links these cells only in the observed branch.
    expect(links[0]).toBeGreaterThan(0); expect(links[1]).toBe(0);
    if (viewport.width === 390) {
      await expect(canvases.first()).toBeInViewport({ratio:1});
      await expect(canvases.last()).toBeInViewport({ratio:1});
    }
    await comparison.screenshot({ path: testInfo.outputPath(`mutation-family-${viewport.width}-paired.png`) });

    if (viewport.width !== 390) {
      await page.getByRole("button", { name: "Advance both 1 generation" }).click();
      const arms = comparison.locator("figure");
      await expect(arms.nth(0).locator("figcaption")).toContainText("generation 3");
      await expect(arms.nth(1).locator("figcaption")).toContainText("generation 3");
      await page.getByRole("button", { name: "Compare to native end" }).click();
      await expect(comparison.getByText(/Matched comparison ended at generation/)).toBeVisible();
      await expect(arms.nth(0)).toContainText(/world extinct|horizon reached/);
      await expect(arms.nth(1)).toContainText(/world extinct|horizon reached/);
    }

    await page.getByRole("button", { name: "Return to habitat" }).click();
    await expect(comparison).toHaveCount(0);
    await expect(page.getByText(/Habitat · generation \d+ \/ 180/)).toContainText(String(pausedGeneration));
    const resume = page.getByRole("button", { name: "Resume habitat" });
    await expect.soft(resume).toBeVisible();
    await expect(page.getByRole("button", { name: "Compare family histories" })).toBeFocused();
    const returnedBoard = await board.evaluate(node => {
      const canvas = node as HTMLCanvasElement;
      const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
      let ink = 0, checksum = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] !== 0 || pixels[i + 1] !== 0 || pixels[i + 2] !== 0 || pixels[i + 3] !== 0) ink++;
        checksum = (checksum * 31 + pixels[i] * 3 + pixels[i + 1] * 5 + pixels[i + 2] * 7 + pixels[i + 3]) >>> 0;
      }
      return { width: canvas.width, height: canvas.height, ink, checksum };
    });
    expect(returnedBoard).toEqual(pausedBoard);
    await page.waitForTimeout(1_100);
    await expect(page.getByText(/Habitat · generation \d+ \/ 180/)).toContainText(String(pausedGeneration));
    await page.setViewportSize({ width: viewport.width, height: viewport.height - 100 });
    await expect.poll(() => board.evaluate(node => (node as HTMLCanvasElement).height)).toBeLessThan(returnedBoard.height);

    // Pending form values must not switch discovery eligibility before restart.
    await page.getByLabel("Bond mode").selectOption("fixed");
    await expect(page.getByRole("button", { name: "Find next mutation" })).toBeEnabled();
    await page.getByRole("button", { name: "Find next mutation" }).click();
    await expect(page.getByRole("button", { name: "Cancel search" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel search" }).click();
    await expect(page.getByRole("button", { name: "Resume habitat" })).toBeVisible();
    await page.getByRole("button", { name: "Restart with these settings" }).click();
    await expect(page.getByRole("button", { name: "Find next mutation" })).toBeDisabled();
    await expect(page.getByText(/mutations are off in fixed mode/i)).toBeVisible();
    expect(errors).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
