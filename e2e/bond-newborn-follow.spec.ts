import { test, expect } from "@playwright/test";

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 1000 }]) {
  test(`follows a real branch-local newborn through movement and division at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/experiment/bonds");
    await expect(page.getByRole("heading", { name: "Bond habitat" })).toBeVisible();
    await page.getByLabel("Experiment seed").fill("4");
    await page.getByRole("button", { name: "Restart with these settings" }).click();
    await page.getByRole("button", { name: "Start habitat" }).click();
    const birth = page.getByRole("region", { name: "Observed mutation" });
    await expect(birth).toBeVisible({ timeout: 20_000 });
    await expect(birth).toContainText(/before division \d+\/255 → daughter #\d+ \d+\/255/);
    await birth.getByRole("button", { name: "Compare family histories" }).click();

    const comparison = page.getByRole("region", { name: "Paired family histories" });
    await comparison.getByLabel("First difference outcome").selectOption("births");
    await comparison.getByRole("button", { name: "Find first difference" }).click();
    const result = comparison.getByRole("group", { name: "First family difference" });
    await expect(result).toContainText("generation 11");
    await expect(result).toContainText("Observed branch: 0 · unchanged branch: 1");
    const follow = result.getByRole("button", { name: "Follow this newborn" });
    await expect(follow).toBeVisible();
    if (viewport.width < 680) {
      const boards = comparison.locator('figure');
      await expect(boards.first().getByRole('button')).toHaveCount(0);
      await boards.last().getByRole('button', { name: 'Follow marked newborn #4' }).click();
    } else await follow.click();

    const panel = comparison.getByRole("region", { name: "Newborn follow" });
    await expect(panel).toContainText("Following #4 · generation 11");
    await expect(panel).toContainText("UNCHANGED BRANCH");
    await expect(panel).toContainText("spatial context, not a matching organism ID");
    await expect(comparison.getByRole("button", { name: "Pause newborn follow" })).toBeVisible();
    await expect(panel).toContainText("Cell 4, 49", { timeout: 5_000 });
    await expect(panel).toContainText("Cell 4, 48", { timeout: 5_000 });
    await comparison.getByRole("button", { name: "Pause newborn follow" }).click();
    await expect(comparison.getByRole("button", { name: "Resume newborn follow at 1×" })).toBeVisible();
    await comparison.getByRole("button", { name: "Resume newborn follow at 1×" }).click();
    await expect(panel).toContainText(/First native division recorded: newborn #4 produced #8 at generation 19\. Playback paused\./, { timeout: 12_000 });
    await expect(comparison.getByRole("button", { name: "Pause newborn follow" })).toHaveCount(0);
    await expect(comparison.getByRole("button", { name: "Resume both at 1×" })).toBeEnabled();
    await expect(comparison.locator("figure canvas").nth(1)).toHaveAccessibleName(/generation 19, comparison cell 2404/);
    if (viewport.width < 680) {
      await expect(panel).toBeInViewport({ ratio: 1 });
      await expect(comparison.locator("figure canvas").first()).toBeInViewport({ ratio: 1 });
      await expect(comparison.locator("figure canvas").last()).toBeInViewport({ ratio: 1 });
    }
    await page.screenshot({ path: testInfo.outputPath(viewport.width < 680 ? "newborn-follow-phone.png" : "newborn-follow-desktop.png"), fullPage: true });
    if (viewport.width < 680) {
      await panel.getByRole("button", { name: "Return to paired histories" }).click();
    } else {
      await comparison.getByRole("button", { name: "Resume both at 1×" }).click();
      await expect(comparison.getByText(/Both histories · generation 20 ·/)).toBeVisible();
      await comparison.getByRole("button", { name: "Pause both histories" }).click();
    }
    await expect(panel).toHaveCount(0);
    await comparison.getByLabel("First difference outcome").selectOption("attachment");
    await expect(comparison.getByLabel("First difference outcome")).toHaveValue("attachment");
    await comparison.getByRole("button", { name: "Return to habitat" }).click();
    await expect(comparison).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Resume habitat" })).toBeVisible();
  });
}
