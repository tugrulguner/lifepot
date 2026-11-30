import { expect, test } from "@playwright/test";



async function openTrial(page: import("@playwright/test").Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto("/learn/mobility-trial");
  await expect(page.getByRole("heading", { name: "Mobility in a grazer family" })).toBeVisible();
}

test("family inspection uses native habitat art, bounded history, valid reset, and no API", async ({ page }, testInfo) => {
  const apiRequests: string[] = [];
  page.on("request", request => { if (new URL(request.url()).pathname.startsWith("/api/")) apiRequests.push(request.url()); });
  await page.route("**/api/**", route => route.abort());
  await openTrial(page, 1280, 850);
  await expect(page.getByRole("region", { name: "Experiment controls" })).toBeVisible();
  await expect(page.getByRole("img", { name: /Microscopic grazer habitat at generation 0/ })).toBeVisible();
  await expect(page.getByText(/1 living · 0 living descendants/)).toBeVisible();
  const study = page.getByRole("region", { name: "What happened across ten seeds?" });
  await expect(study).toContainText("10 of 10 paired worlds");
  await expect(study).toContainText("8 of 10 paired worlds");
  await expect(page.locator(".mobility-family-list article").first()).toContainText("Mobility trait: 64");

  const canvas = page.locator("canvas.mobility-board");
  await expect(canvas).toBeInViewport({ ratio: 0.5 });
  await expect(page.locator(".mobility-current-story")).toBeInViewport({ ratio: 1 });
  const pixelEvidence = await canvas.evaluate(el => {
    const c = el as HTMLCanvasElement, ctx = c.getContext("2d")!;
    const image = ctx.getImageData(0, 0, c.width, c.height).data;
    const colors = new Set<string>();
    for (let i = 0; i < image.length; i += 4 * 23) colors.add(`${image[i]},${image[i + 1]},${image[i + 2]}`);
    return colors.size;
  });
  expect(pixelEvidence).toBeGreaterThan(8);

  await page.getByRole("button", { name: "Step one generation" }).click();
  await expect(page.getByRole("img", { name: /generation 1/ })).toBeVisible();
  await page.getByLabel("Seed (next reset)").fill("-1");
  await page.getByRole("button", { name: "Reset this arm" }).click();
  await expect(page.locator(".mobility-seed-error")).toContainText("current run is unchanged");
  await expect(page.getByRole("img", { name: /generation 1/ })).toBeVisible();
  await expect(page.getByText(/CURRENT RUN · SEED 17 · 64 MOBILITY/)).toBeVisible();
  await page.getByLabel("Mobility arm").selectOption("192");
  await expect(page.getByText(/CURRENT RUN · SEED 17 · 192 MOBILITY/)).toBeVisible();
  await expect(page.locator(".mobility-family-list article").first()).toContainText("Mobility trait: 192");
  await page.getByLabel("Mobility arm").selectOption("64");
  await page.getByLabel("Seed (next reset)").fill("29");
  await page.getByRole("button", { name: "Reset this arm" }).click();
  await expect(page.getByText(/CURRENT RUN · SEED 29 · 64 MOBILITY/)).toBeVisible();
  await expect(page.getByText(/Generation 0 · 1 living · 0 living descendants/)).toBeVisible();

  await page.getByRole("button", { name: "Step one generation" }).click();
  await expect(page.getByRole("img", { name: /generation 1/ })).toBeVisible();
  await page.getByRole("button", { name: "Reset this arm" }).click();
  await expect(page.getByRole("img", { name: /generation 0/ })).toBeVisible();

  await page.getByRole("button", { name: /Organism #1 · founder/ }).click();
  await expect(page.locator(".mobility-current-story")).toContainText("Selected #1: living founder");
  const boardBox = await canvas.boundingBox();
  const cueBox = await page.locator(".mobility-current-story").boundingBox();
  expect(boardBox).not.toBeNull(); expect(cueBox).not.toBeNull();
  expect(Math.abs((boardBox!.x + boardBox!.width / 2) - (cueBox!.x + cueBox!.width / 2))).toBeLessThan(620);

  await page.getByLabel("Seed (next reset)").fill("17");
  await page.getByRole("button", { name: "Reset this arm" }).click();
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find(el => el.textContent === "Step one generation") as HTMLButtonElement;
    for (let i = 0; i < 80; i++) button.click();
  });
  const descendant = page.getByRole("button", { name: /Organism #2 · descendant/ });
  await expect(descendant).toBeVisible();
  await descendant.click();
  await expect(page.locator(".mobility-current-story")).toContainText(/Selected #2: .*#1/);
  await page.getByText(/Recent family events/).click();
  await expect(page.getByText(/At most 24 recent events are retained/i)).toBeVisible();
  expect(await page.locator(".mobility-family-panel details li").count()).toBeLessThanOrEqual(24);
  await page.screenshot({ path: testInfo.outputPath("mobility-trial-desktop.png"), fullPage: true });
  expect(apiRequests).toEqual([]);
});

test("phone keeps the live habitat and selected-family cue visible together", async ({ page }, testInfo) => {
  await openTrial(page, 390, 844);
  expect((await page.locator("canvas.mobility-board").boundingBox())!.width).toBeGreaterThanOrEqual(320);
  const canvas = page.locator("canvas.mobility-board");
  await expect(canvas).toBeInViewport({ ratio: 0.5 });
  const cue = page.locator(".mobility-current-story");
  await expect(cue).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: /Organism #1 · founder/ }).click();
  await expect(cue).toContainText("Selected #1: living founder");
  const boxes = await Promise.all([canvas.boundingBox(), cue.boundingBox()]);
  expect(boxes[0]).not.toBeNull(); expect(boxes[1]).not.toBeNull();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(Math.abs((boxes[0]!.x + boxes[0]!.width / 2) - (boxes[1]!.x + boxes[1]!.width / 2))).toBeLessThan(260);
  await page.screenshot({ path: testInfo.outputPath("mobility-trial-phone.png"), fullPage: true });
});

test("last-generation work stays bounded and playback stops at the horizon", async ({ page }) => {
  await openTrial(page, 1280, 850);
  const step = page.getByRole("button", { name: "Step one generation" });
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find(el => el.textContent === "Step one generation") as HTMLButtonElement;
    for (let i = 0; i < 176; i++) button.click();
  });
  await expect(page.getByRole("img", { name: /generation 176/ })).toBeVisible();
  await expect(step).toBeEnabled();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect.poll(async () => Number((await page.locator("canvas.mobility-board").getAttribute("aria-label"))?.match(/generation (\d+)/)?.[1]), { timeout: 30_000 }).toBeGreaterThan(176);
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Step one generation" })).toBeDisabled();
});
