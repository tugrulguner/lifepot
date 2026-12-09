import { test, expect } from "@playwright/test";

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 1000 }]) {
  test(`finds and rewinds the first native family difference at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/experiment/bonds");
    await expect(page.getByRole("heading", { name: "Bond habitat" })).toBeVisible();
    await page.getByLabel("Experiment seed").fill("4");
    await page.getByRole("button", { name: "Restart with these settings" }).click();
    await page.getByRole("button", { name: "Start habitat" }).click();
    const birth = page.getByRole("region", { name: "Observed mutation" });
    await expect(birth).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Pause habitat" }).click();
    await page.getByRole("button", { name: "Compare family histories" }).click();
    const comparison = page.getByRole("region", { name: "Paired family histories" });
    await expect(comparison).toBeVisible();

    await expect(comparison.getByLabel("First difference outcome")).toHaveValue("attachment");
    await comparison.getByRole("button", { name: "Find first difference" }).click();
    const attachmentResult = comparison.getByRole("group", { name: "First family difference" });
    await expect(attachmentResult).toContainText("generation 2");
    await expect(attachmentResult).toContainText("Observed parent bond: attached · unchanged parent bond: not attached");
    await comparison.getByRole("button", { name: "Rewind one generation" }).click();
    await expect(comparison).toContainText(/generation 1 · shared native frame before focal birth/i);
    await expect(comparison.getByRole("group", { name: "First family difference" })).toHaveCount(0);
    const resume = comparison.getByRole("button", { name: "Resume both at 1×" });
    await resume.scrollIntoViewIfNeeded();
    await expect(resume).toBeInViewport({ ratio: 1 });
    const scrollBeforeReplay = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => new Promise<void>(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    }));
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollBeforeReplay);
    await resume.click();
    await expect(comparison.getByText(/Both histories · generation 2 · 1×/)).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollBeforeReplay);
    await expect(comparison.getByRole("button", { name: "Pause both histories" })).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollBeforeReplay);
    const pause = comparison.getByRole("button", { name: "Pause both histories" });
    await pause.scrollIntoViewIfNeeded();
    await pause.click();

    await comparison.getByLabel("First difference outcome").selectOption("births");
    await comparison.getByRole("button", { name: "Advance both 1 generation" }).click();
    await comparison.getByRole("button", { name: "Find first difference" }).click();
    const result = comparison.getByRole("group", { name: "First family difference" });
    await expect(result).toBeVisible();
    await expect(result).toContainText("generation 11");
    await expect(result).toContainText("Observed branch: 0 · unchanged branch: 1");
    await expect(result).toContainText("Cell 4, 49");
    await expect(result).toContainText(/other family had no birth there this step/i);
    await expect(comparison.getByRole("button", { name: "Rewind one generation" })).toBeEnabled();
    const canvases = comparison.locator("figure canvas");
    if (viewport.width < 680) {
      await expect(canvases.first()).toBeInViewport({ ratio: 1 });
      await expect(canvases.last()).toBeInViewport({ ratio: 1 });
      await expect(result).toBeInViewport({ ratio: 1 });
    }
    await page.screenshot({ path: testInfo.outputPath('first-birth-difference.png') });
    await comparison.getByRole("button", { name: "Rewind one generation" }).click();
    await expect(comparison).toContainText(/generation 10 · immediately preceding paired frame; histories may already have diverged/i);
    await expect(canvases.first()).toHaveAccessibleName(/generation 10, comparison cell 2454/);
    await expect(canvases.last()).toHaveAccessibleName(/generation 10, comparison cell 2454/);
    await expect(comparison.getByRole("group", { name: "First family difference" })).toHaveCount(0);
    await comparison.getByRole("button", { name: "Advance both 1 generation" }).click();
    await expect(result).toContainText("generation 11");
    await expect(canvases.last()).toHaveAccessibleName(/generation 11, comparison cell 2454/);
  });
}

test("cancels and restarts a bounded scan from the original fork after native horizon", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/experiment/bonds");
  await page.getByLabel("Experiment seed").fill("1847");
  await page.getByRole("button", { name: "Restart with these settings" }).click();
  await page.getByRole("button", { name: "Start habitat" }).click();
  const birth = page.getByRole("region", { name: "Observed mutation" });
  await expect(birth).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Pause habitat" }).click();
  await page.getByRole("button", { name: "Compare family histories" }).click();
  const comparison = page.getByRole("region", { name: "Paired family histories" });
  await expect(comparison).toBeVisible();
  await comparison.getByLabel("First difference outcome").selectOption("births");
  await comparison.getByRole("button", { name: "Find first difference" }).click();
  const cancel = comparison.getByRole("button", { name: "Cancel search" });
  await expect(cancel).toBeVisible();
  await cancel.click();
  await expect(comparison.getByRole("status").last()).toContainText("search cancelled");

  await comparison.getByRole("button", { name: "Find first difference" }).click();
  const status = comparison.getByRole("status").last();
  await expect(status).toContainText(/Family birth counts stayed equal through generation 180/i);
  await expect(comparison.getByRole("button", { name: "Resume both at 1×" })).toBeDisabled();
  // Search again after the paired stop; it must still start at the original fork.
  await comparison.getByRole("button", { name: "Find first difference" }).click();
  await expect(status).toContainText(/Family birth counts stayed equal through generation 180/i);
  await comparison.getByRole("button", { name: "Return to habitat" }).click();
  await expect(comparison).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Resume habitat" })).toBeVisible();
});
