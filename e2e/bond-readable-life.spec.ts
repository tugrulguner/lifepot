import { test, expect, type Locator } from "@playwright/test";

// Count the painted glyph inside the mapped cell, not a DOM label.
async function markerInk(board: Locator, color = 0x005d58, tileX = 2, tileY = 2) {
  return board.evaluate((node, [x,y,rgb]) => {
    const c = node as HTMLCanvasElement, ctx = c.getContext('2d')!;
    const pitch = Math.min(c.width, c.height) / 5;
    const pixels = ctx.getImageData(Math.floor(x*pitch), Math.floor(y*pitch), Math.floor(pitch), Math.floor(pitch)).data;
    let n = 0;
    for (let i=0; i<pixels.length; i+=4) if (((pixels[i] << 16) | (pixels[i+1] << 8) | pixels[i+2]) === rgb) n++;
    return n;
  }, [tileX,tileY,color]);
}

for (const viewport of [{ width: 375, height: 844 }, { width: 390, height: 844 }, { width: 1440, height: 1000 }]) {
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
    expect(await markerInk(boards.nth(1), 0x087046), 'net gain at the living subject').toBeGreaterThan(4);
    expect(await markerInk(boards.first(), 0x087046)).toBe(0);
    expect(await markerInk(boards.nth(1)), 'feeding is painted at the selected cell').toBeGreaterThan(2);
    expect(await markerInk(boards.first()), 'do not copy the event into the other history').toBe(0);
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
    expect(await markerInk(boards.nth(1), 0xa13444), 'net loss at division despite a meal').toBeGreaterThan(4);
    expect(await markerInk(boards.first(), 0xa13444)).toBe(0);
    for (const [color, y] of [[0x163f83, 2], [0x77265f, 3]]) {
      expect(await markerInk(boards.nth(1), color, 2, y)).toBeGreaterThan(20);
      expect(await markerInk(boards.first(), color, 2, y)).toBe(0);
    }
    for (const role of ["Parent #4", "Newborn #8"]) {
      const row = panel.getByText(role, { exact: false }).filter({ hasText: /· cell/ });
      expect(await row.evaluate(label => parseFloat(getComputedStyle(label).fontSize))).toBeGreaterThanOrEqual(12);
      const aligned = await row.evaluate(label => {
        const icon = label.previousElementSibling!.getBoundingClientRect();
        const text = label.getBoundingClientRect();
        return Math.abs((icon.top + icon.bottom - text.top - text.bottom) / 2) < 4;
      });
      expect(aligned, `${role} symbol must stay with its label`).toBe(true);
    }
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
  expect(await markerInk(board, 0xa13444)).toBeGreaterThan(4);
  expect(await markerInk(board)).toBeGreaterThan(2);
  await button('Advance both 1 generation').click();
  await expect(panel).toContainText('cause: starvation'); await expect(panel).toContainText('Last stored energy 1.2');
  await expect(panel).toContainText('Energy at death 0.0');
  await expect(panel).not.toContainText('1.2 → 0.0');
  expect(await markerInk(board, 0xa13444)).toBe(0);
  expect(await markerInk(board, 0x633951)).toBeGreaterThan(4);
  await expect(panel).toContainText('Resource feeding event · cell 27');
  expect(await markerInk(board)).toBeGreaterThan(2);
  await button('Advance both 1 generation').click(); await expect(panel).toHaveCount(0);
  expect(await markerInk(board)).toBe(0);
});

test.describe('375px touch reduced-motion newborn follow', () => {
  test.use({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });

  test('keeps both boards and the follow panel in view throughout uninterrupted playback', async ({ page }) => {
    await page.goto('/experiment/bonds');
    await page.getByLabel('Experiment seed').fill('4');
    await page.getByRole('button', { name: 'Restart with these settings' }).click();
    await page.getByRole('button', { name: 'Start habitat' }).click();
    const birth = page.getByRole('region', { name: 'Observed mutation' });
    await expect(birth).toBeVisible({ timeout: 20_000 });
    const comparison = page.getByRole('region', { name: 'Paired family histories' });
    await birth.getByRole('button', { name: 'Compare family histories' }).click();
    await comparison.getByLabel('First difference outcome').selectOption('births');
    await comparison.getByRole('button', { name: 'Find first difference' }).click();
    const result = comparison.getByRole('group', { name: 'First family difference' });
    await expect(result).toContainText('generation 11');
    await result.getByRole('button', { name: 'Follow this newborn' }).tap();
    const panel = comparison.getByRole('region', { name: 'Newborn follow' });
    await expect(panel).toContainText('Following #4 · generation 11');
    await expect(panel).toBeFocused();
    const scrollAtFollowStart = await page.evaluate(() => window.scrollY);
    const canvases = comparison.locator('figure canvas');
    const expectFollowLayoutInViewport = async () => {
      for (const element of [canvases.nth(0), canvases.nth(1), panel]) {
        const bounds = await element.boundingBox();
        expect(bounds, 'follow content has a layout box').not.toBeNull();
        expect(bounds!.y).toBeGreaterThanOrEqual(0);
        expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(667);
      }
    };
    await expect(panel).toContainText('Resource feeding event · cell 2454 (4, 49)', { timeout: 10_000 });
    await expectFollowLayoutInViewport();
    expect(await page.evaluate(() => window.scrollY), 'playback must not move the page after follow starts').toBe(scrollAtFollowStart);
    await expect(panel).toContainText(/First native division recorded: newborn #4 produced #8 at generation 19\. Playback paused\./, { timeout: 15_000 });
    await expectFollowLayoutInViewport();
    expect(await page.evaluate(() => window.scrollY), 'playback must not move the page after follow starts').toBe(scrollAtFollowStart);
  });
});