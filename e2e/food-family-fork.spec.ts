import { expect, test } from "@playwright/test";

import { createFixedHabitat, advanceFixedHabitat } from "../src/game/fixed-habitat";
import { createHabitatCheckpoint, encodeHabitatCheckpoint } from "../src/game/habitat-checkpoint";
import { createRunEvidence, observeRun } from "../src/game/run-evidence";
import { defaultConfig } from "../src/game/setup";

// Independently measured by stepping the native world and joining new IDs to parents.
for (const fixture of [{seed:29,id:1,births:[2,2],alive:[0,0],food:[615,815]}, {seed:83,id:64,births:[5,5],alive:[2,3],food:[480,536]}]) {
  test(`native checkpoint ${fixture.seed}: compare measured family output and return to generation 12`, async ({page}) => {
    const start=createFixedHabitat({seed:fixture.seed, config:defaultConfig()});
    let evidence=createRunEvidence(start);
    const state=advanceFixedHabitat(start,12,next=>{evidence=observeRun(evidence,next);});
    const wire=encodeHabitatCheckpoint(createHabitatCheckpoint({id:"61c539c3-ef4d-4425-a567-803a89d3e099",name:"Paired pond",createdAt:100,savedAt:200,parentId:null,state,evidence}));
    await page.route("**/api/**",route=>route.abort());
    await page.goto("/experiment");
    const lib=page.getByRole("region",{name:"Saved habitats — fixed-habitat checkpoints"});
    await lib.getByLabel("Import a habitat backup").setInputFiles({name:"pond.json",mimeType:"application/json",buffer:Buffer.from(wire)});
    await lib.getByRole("button",{name:"Open paused habitat: Paired pond"}).click();
    await page.getByRole("button",{name:"Compare local food",exact:true}).click();
    const view=page.getByRole("region",{name:"Food-family fork comparison"});
    await expect(view).toContainText(`Founder grazer #${fixture.id} · started at generation 12`);
    await view.getByRole("button",{name:"Play · 1×"}).click();
    await expect(view).toContainText("comparison complete",{timeout:12000});
    await expect(view.locator("[data-branch-generation]")).toHaveText(["30","30"]);
    for(const [i,label] of ["Unchanged branch","Food added branch"].entries()) {
      const arm=view.getByRole("article",{name:label,exact:true});
      for (const [metric,value] of [["Births since fork",fixture.births[i]],["New family members alive",fixture.alive[i]],["Food in marked patch",fixture.food[i].toFixed(1)],["Actual food added",i?"216.0":"0.0"]] as const)
        await expect(arm.getByText(metric,{exact:true}).locator("..").locator("dd")).toHaveText(String(value));
    }
    await view.getByRole("button",{name:"Return to original world"}).click();
    await expect(page.getByTestId("generation")).toHaveText("12 / 180");
  });
}

for (const width of [390, 1280]) {
  test(`${width}px fixed habitat runs a paused, side-by-side food-family comparison and returns intact`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const errors: string[] = [];
    const apiRequests: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/api/**", route => { apiRequests.push(route.request().url()); return route.abort(); });
    await page.goto("/experiment");
    await page.getByRole("button", { name: "Explore deterministic preset", exact: true }).click();
    await page.getByLabel("World policy").selectOption("fixed");
    // Ordinary fixed worlds do not require opting into the save library.
    if (width === 1280) await page.getByLabel("Enable same-world save and continuation").check();
    else await page.getByLabel("Enable same-world save and continuation").uncheck();
    await page.getByRole("button", { name: "Seed ecosystem" }).click();
    await expect.poll(async () => Number((await page.getByTestId("generation").innerText()).split("/")[0])).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByRole("button", { name: "Inspect a living organism", exact: true }).click();
    await expect(page.getByRole("button", { name: "Compare local food", exact: true })).toBeVisible();
    const originalGeneration = await page.getByTestId("generation").innerText();
    const closeUp = page.getByRole('button', { name:'Close-up view', exact:true });
    if (!(await closeUp.isVisible())) await page.getByRole('button',{name:'View options',exact:true}).click();
    await closeUp.click();
    await expect(page.getByLabel('Camera zoom',{exact:true})).toHaveText('2×');
    const originalOrganism = await page.locator("#creature-inspector .organism-portrait strong").innerText();
    await page.getByRole("button", { name: "Compare local food", exact: true }).click();
    const comparison = page.getByRole("region", { name: "Food-family fork comparison" });
    await expect(comparison).toBeVisible();
    await expect(comparison.getByRole("button", { name: "Play · 1×", exact: true })).toBeVisible();
    await expect(comparison.getByRole("button", { name: "Step both branches once", exact: true })).toBeEnabled();
    await expect(comparison.getByRole("article", { name: "Unchanged branch" })).toBeVisible();
    await expect(comparison.getByRole("article", { name: "Food added branch" })).toBeVisible();
    const branchGeneration = await comparison.locator("[data-branch-generation]").allTextContents();
    expect(branchGeneration).toHaveLength(2);
    expect(branchGeneration[0]).toBe(branchGeneration[1]);
    const branchNumbers = await comparison.getByRole("article").evaluateAll(articles => articles.map(article => {
      const values = Object.fromEntries([...article.querySelectorAll("dl div")].map(row => [row.querySelector("dt")?.textContent ?? "", row.querySelector("dd")?.textContent ?? ""]));
      return { births: Number(values["Births since fork"]), descendants: Number(values["New family members alive"]), added: Number(values["Actual food added"]) };
    }));
    expect(branchNumbers).toHaveLength(2);
    for (const branch of branchNumbers) {
      expect(Number.isInteger(branch.births)).toBe(true);
      expect(Number.isInteger(branch.descendants)).toBe(true);
      expect(branch.added).toBeGreaterThanOrEqual(0);
    }
    await expect(comparison.getByText("Actual food added", { exact: true })).toHaveCount(2);
    await expect(comparison.getByRole("article", { name: "Unchanged branch" }).getByText("Off", { exact: true })).toBeVisible();
    const scores = comparison.getByRole("table", {name:"Family outcomes at the same generation"});
    await expect(scores.getByRole("row", {name:/New descendants alive/})).toHaveText("New descendants alive00");
    await expect(comparison).toBeFocused();
    await expect(comparison.locator("canvas").first()).toBeInViewport({ ratio: .8 });
    await page.screenshot({ path: `test-results/food-family-fork-${width}.png`, fullPage: true });

    await comparison.getByRole("button", { name: "Step both branches once", exact: true }).click();
    const stepped = await comparison.locator("[data-branch-generation]").allTextContents();
    expect(stepped).toHaveLength(2);
    expect(stepped[0]).toBe(stepped[1]);
    expect(stepped[0]).not.toBe(branchGeneration[0]);
    await comparison.getByRole("button", { name: "Play · 1×", exact: true }).click();
    await expect(comparison.getByRole("button", { name: "Pause comparison", exact: true })).toBeVisible();
    await expect.poll(async () => comparison.locator("[data-branch-generation]").first().innerText()).not.toBe(stepped[0]);
    await comparison.getByRole("button", { name: "Pause comparison", exact: true }).click();
    const pausedGeneration = await comparison.locator("[data-branch-generation]").allTextContents();
    expect(pausedGeneration[0]).toBe(pausedGeneration[1]);

    await comparison.getByRole("button", { name: "Return to original world", exact: true }).click();
    await expect(page.getByTestId("generation")).toHaveText(originalGeneration);
    await expect(page.getByLabel('Camera zoom',{exact:true})).toHaveText('2×');
    await expect(page.locator("#creature-inspector .organism-portrait strong")).toHaveText(originalOrganism);
    await expect(page.getByRole("button", { name: "Compare local food", exact: true })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    expect(apiRequests).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("adaptive ordinary play does not offer a fixed-habitat food comparison", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/**", route => route.abort());
  await page.goto("/experiment");
  await page.getByRole("button", { name: "Explore deterministic preset", exact: true }).click();
  await page.getByRole("button", { name: "Seed ecosystem" }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(page.getByRole("button", { name: "Compare local food", exact: true })).toHaveCount(0);
});

test("recorded replays do not offer a fixed-habitat food comparison", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/**", route => route.abort());
  await page.goto("/experiment");
  await page.getByLabel("Import a LifePot world export", { exact: true }).setInputFiles("e2e/fixtures/my-worlds/pond-notebook.json");
  await page.getByRole("button", { name: "Reopen and replay" }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Inspect a living organism", exact: true }).click();
  await expect(page.getByRole("button", { name: "Compare local food", exact: true })).toHaveCount(0);
});
