import { test, expect, type Locator } from "@playwright/test";

// Count the painted feeding glyph inside the mapped cell, not a DOM label.
async function feedingInk(board: Locator, tileX = 2, tileY = 2) {
  return board.evaluate((node, [x,y]) => {
    const c = node as HTMLCanvasElement, ctx = c.getContext('2d')!;
    const pitch = Math.min(c.width, c.height) / 5;
    const pixels = ctx.getImageData(Math.floor(x*pitch), Math.floor(y*pitch), Math.floor(pitch), Math.floor(pitch)).data;
    let n = 0;
    for (let i=0; i<pixels.length; i+=4) if (pixels[i] === 0 && pixels[i+1] === 93 && pixels[i+2] === 88) n++;
    return n;
  }, [tileX,tileY]);
}

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 1000 }]) {
  test(`shows newborn and parent as distinct native events at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/experiment/bonds");
    await page.getByLabel("Experiment seed").fill("4");
    await page.getByRole("button", { name: "Restart with these settings" }).click();
    await page.getByRole("button", { name: "Start habitat" }).click();
    const birth = page.getByRole("region", { name: "Observed mutation" });
    await expect(birth).toBeVisible({ timeout: 20_000 });
    await birth.getByRole("button", { name: "Compare family histories" }).click();
    const comparison = page.getByRole("region", { name: "Paired family histories" });
    await comparison.getByLabel("First difference outcome").selectOption("births");
    await comparison.getByRole("button", { name: "Find first difference" }).click();
    const result = comparison.getByRole("group", { name: "First family difference" });
    await expect(result).toContainText("generation 11");
    await result.getByRole("button", { name: "Follow this newborn" }).click();
    const panel = comparison.getByRole("region", { name: "Newborn follow" });
    await expect(panel).toContainText("Following #4 · generation 11");
    await comparison.getByRole("button", { name: "Pause newborn follow" }).click();
    if (await panel.getByText(/Following #4 · generation 11/).count()) {
      await comparison.getByRole("button", { name: "Advance both 1 generation" }).click();
    }
    await expect(panel).toContainText("Following #4 · generation 12");
    await expect(panel).toContainText("Resource feeding event · cell 2454 (4, 49)");
    await expect(panel).toContainText("52.2 → 63.9");
    await expect(panel).toContainText("↑");
    const boards = comparison.locator('figure canvas');
    expect(await feedingInk(boards.nth(1)), 'feeding is painted at the selected cell').toBeGreaterThan(2);
    expect(await feedingInk(boards.first()), 'do not copy the event into the other history').toBe(0);
    await expect(panel.getByText("How to read this follow")).toBeVisible();
    const explainer = panel.locator("details");
    await expect(explainer).not.toHaveAttribute("open", "");
    const summary = explainer.locator("summary");
    await summary.focus();
    await summary.press("Enter");
    await expect(explainer).toHaveAttribute("open", "");
    await summary.press("Space");
    await expect(explainer).not.toHaveAttribute("open", "");
    await expect(comparison.getByRole("button", { name: "Advance both 1 generation" })).toBeEnabled();
    await comparison.getByRole("button", { name: "Resume newborn follow at 1×" }).click();
    await expect(panel).toContainText(/First native division recorded: newborn #4 produced #8 at generation 19\. Playback paused\./, { timeout: 15_000 });
    await expect(panel).toContainText("Parent #4 · cell 2404 (4, 48)");
    await expect(panel).toContainText("Newborn #8 · cell 2454 (4, 49)");
    await expect(comparison.locator("figure canvas").nth(1)).toHaveAccessibleName(/generation 19, comparison cell 2404/);
    await expect(comparison.getByRole("button", { name: "Resume both at 1×" })).toBeEnabled();
    if (viewport.width < 680) {
      await expect(comparison.locator("figure canvas").first()).toBeInViewport({ ratio: 1 });
      await expect(comparison.locator("figure canvas").last()).toBeInViewport({ ratio: 1 });
    }
    await page.screenshot({ path: testInfo.outputPath(viewport.width < 680 ? "readable-life-phone.png" : "readable-life-desktop.png"), fullPage: true });
  });
}

test('a meal can coincide with falling energy and recorded death', async ({ page }) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/experiment/bonds');
  const button = (name: string) => page.getByRole('button', {name, exact:true});
  await page.getByLabel('Experiment seed').fill('74');
  await page.getByLabel('Food').selectOption('scarce');
  await button('Restart with these settings').click();
  await button('Start habitat').click();
  await button('Compare family histories').click();
  await page.getByLabel('First difference outcome').selectOption('births');
  await button('Find first difference').click();
  await button('Follow this newborn').click();
  await button('Pause newborn follow').click();
  const panel = page.getByRole('region',{name:'Newborn follow'});
  const title = panel.getByText(/Following #4 · generation/);
  const start = Number((await title.innerText()).match(/generation (\d+)/)?.[1]);
  expect(start).toBeGreaterThanOrEqual(11); expect(start).toBeLessThan(42);
  for (let i=start; i<42; i++) await button('Advance both 1 generation').click();
  const board = page.getByRole('region',{name:'Paired family histories'}).locator('figure canvas').nth(1);
  await expect(panel).toContainText('3.5 → 1.2'); await expect(panel).toContainText('↓');
  expect(await feedingInk(board)).toBeGreaterThan(2);
  await button('Advance both 1 generation').click();
  await expect(panel).toContainText('cause: starvation'); await expect(panel).toContainText('1.2 → 0.0');
  await expect(panel).toContainText('Resource feeding event · cell 27');
  expect(await feedingInk(board)).toBeGreaterThan(2);
  await button('Advance both 1 generation').click(); await expect(panel).toHaveCount(0);
  expect(await feedingInk(board)).toBe(0);
});
