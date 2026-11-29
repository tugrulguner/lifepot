import { expect, test } from "@playwright/test";

import { presetWorld } from "./preset-world";
import { stepSimulation, GRID_SIZE } from "../src/game/world";

for (const width of [390, 1280]) test(`live occupied habitat patch follow at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
  await page.route("**/api/**", route => route.abort());
  await page.goto("/experiment");
  await page.getByRole("button", { name: "Explore deterministic preset" }).click();
  await page.getByLabel("World policy", {exact:true}).selectOption("fixed");
  await page.getByRole("button", { name: /Seed ecosystem/ }).click();
  await page.getByRole("button", {name:"Pause",exact:true}).click();
  const gen=Number((await page.getByTestId("generation").innerText()).split("/")[0]);
  let world=presetWorld(); while(world.generation<gen) world=stepSimulation(world);
  const cell=world.guild.findIndex(Boolean);
  const board = page.locator("canvas.life-canvas");
  await expect(board).toBeVisible();
  const activate = page.getByRole("button", { name: "Track occupied habitat patch" });
  await expect(activate).toBeVisible();
  await expect(activate).toHaveAttribute("aria-pressed", "false");
  const pixelCount = async () => board.evaluate(canvas => {
    const c = canvas as HTMLCanvasElement, ctx = c.getContext("2d")!;
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] === 255 && data[i+1] === 228 && data[i+2] === 131) n++;
    return n;
  });
  expect(await pixelCount()).toBe(0);
  // Reach the opt-in through the camera's advertised Options path.
  if(width===390) await page.getByRole("button", {name:"View options"}).click();
  await page.getByRole("button", { name: "More camera options" }).click();
  await expect(page.getByRole("region", { name: "Camera options" })).toBeInViewport();
  await activate.click();
  await expect(activate).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("status", { name: "Habitat patch tracking" })).toContainText("Select an occupied patch");
  const boardBox = await board.boundingBox();
  await board.click({position:{x:18+(cell%GRID_SIZE+.5)*(boardBox!.width-36)/GRID_SIZE,y:18+(Math.floor(cell/GRID_SIZE)+.5)*(boardBox!.height-36)/GRID_SIZE}});
  await expect(page.getByRole("status", { name: "Habitat patch tracking" })).toContainText("original members remain");
  await expect.poll(pixelCount).toBeGreaterThan(0);
  const disable = page.getByRole("button", { name: "Track occupied habitat patch" });
  await disable.click();
  await expect(disable).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("status", { name: "Habitat patch tracking" })).toHaveCount(0);
  await expect.poll(pixelCount).toBe(0);
  // Re-enable; Enter on the focused board selects a living organism/patch.
  await disable.click();
  await expect(board).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status", { name: "Habitat patch tracking" })).not.toContainText("Select an occupied patch");
  await expect.poll(pixelCount).toBeGreaterThan(0);
  const generation = await page.getByTestId("generation").textContent();
  await expect(page.getByTestId("generation")).toHaveText(`${gen} / 180`);
  await page.getByRole("button", {name:"Resume",exact:true}).click();
  await expect(page.getByTestId("generation")).not.toHaveText(generation!);
  await expect(page.getByLabel("Habitat patch tracking")).toContainText(/Gen |Tracking ended/);
});
