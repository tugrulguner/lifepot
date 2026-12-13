import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createBondHabitat, stepBondHabitat } from "../src/game/bond-habitat";
import { familyIds, indexOrganisms } from "../src/game/bond-geometry";
import type { BondFood, BondMode } from "../src/game/bond-contract";

type Group = { ids: number[]; meanPropensity: number; size: number; viableDaughters: number; status: string };
type Row = { seed: number; mode: BondMode; food: BondFood; groups: Group[]; eligiblePairs: number; concordant: number; discordant: number; ties: number; score: number | null; solitaryAtEnrollment: number; finalPopulation: number };
const records = JSON.parse(readFileSync(resolve(process.cwd(), "research/bond-cohort-outcomes.json"), "utf8")) as { rows: Row[] };
const rows = records.rows;

type Divergence = { rowIndex: number; groupIndex: number; generation: number; liveIds: number[] };
function findLiveDivergence(): Divergence | undefined {
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    if (!row.groups.length) continue;
    let frame = createBondHabitat(row.seed, row.mode, row.food);
    while (frame.world.generation < 90 && frame.world.outcome === "running") frame = stepBondHabitat(frame);
    if (frame.world.generation !== 90) continue;
    for (let groupIndex = 0; groupIndex < row.groups.length; groupIndex++) {
      const group = row.groups[groupIndex];
      const selectedId = group.ids[0];
      let probe = frame;
      while (probe.world.generation < 180 && probe.world.outcome === "running") {
        probe = stepBondHabitat(probe);
        const living = indexOrganisms(probe.world);
        if (!living.has(selectedId)) break;
        const liveIds = [...familyIds(selectedId, probe.bonds)].filter(id => living.has(id)).sort((a, b) => a - b);
        if (liveIds.length !== group.ids.length || liveIds.some((id, index) => id !== group.ids[index])) {
          return { rowIndex, groupIndex, generation: probe.world.generation, liveIds };
        }
      }
    }
  }
  return undefined;
}
const statusCopy: Record<string, string> = {
  confirmed: "direct daughter output confirmed",
  "confirmed-with-zero-or-censored-pieces": "split confirmed; some daughter pieces had no confirmed output by the horizon",
  "partition-unconfirmed": "split observed, but daughter output did not meet confirmation criteria",
  partitioned: "split observed; outcome follow-up pending",
  following: "still connected at the last observation",
  dissolved: "reduced to one cell",
  fused: "joined with another component",
  lost: "source component was lost",
  horizon: "remained connected through the observation horizon",
  terminated: "follow-up ended before the planned horizon",
  "censored-gap": "follow-up interrupted by a missing generation",
};
const statusText = (status: string) => statusCopy[status] ?? status.replaceAll("-", " ");
const noGroupRow = rows.findIndex(row => row.groups.length === 0);
const nullScoreRow = rows.findIndex(row => row.score === null);
const scoredRow = rows.findIndex(row => row.score !== null);
const zeroOutput = rows.flatMap((row, rowIndex) => row.groups.map((group, groupIndex) => ({ rowIndex, groupIndex, group }))).find(item => item.group.viableDaughters === 0);
const divergingGroup = findLiveDivergence();

for (const viewport of [{ width: 390, height: 844, label: "phone" }, { width: 1280, height: 900, label: "desktop" }]) {
  test(`recorded cohort → native board → ordinary play on ${viewport.label}`, async ({ page }) => {
    expect(rows.length, "generated cohort rows must be present").toBeGreaterThan(0);
    expect(divergingGroup, "actual cohort fixture must include a live connected-set change after generation 90").toBeDefined();
    if (!divergingGroup) throw new Error("Missing recorded cohort/live-divergence fixture");
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.route("**/api/**", route => route.abort());
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/experiment/bonds");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);

    const row = rows[divergingGroup.rowIndex];
    const group = row.groups[divergingGroup.groupIndex];
    const cohort = page.getByRole("region", { name: "Recorded generation-90 cohort" });
    const board = page.getByRole("application", { name: /50 by 50 habitat board/ });
    const boardReadout = page.getByRole("region", { name: "Live bond and event details" });
    const world = cohort.getByLabel("Recorded world");
    const groupSelect = cohort.getByLabel("Enrolled group");
    await world.selectOption(String(divergingGroup.rowIndex));
    await groupSelect.selectOption(String(divergingGroup.groupIndex));
    await expect(cohort).toContainText(`${group.meanPropensity.toFixed(1)} of 255`);
    await expect(cohort).toContainText(`${group.viableDaughters} direct daughter pieces observed by the horizon`);
    await expect(cohort).toContainText(statusText(group.status));
    await cohort.getByRole("button", { name: "Inspect at generation 90" }).click();

    await expect(page.getByText("Habitat · generation 90 / 180", { exact: true })).toBeVisible();
    await expect(boardReadout).toContainText(`enrolled IDs: ${group.ids.join(", ")}`);
    await expect(boardReadout).toContainText(`live connected IDs: ${group.ids.join(", ")}`);
    await expect(board).toHaveAttribute("data-focus-organism-ids", group.ids.join(","));

    const step = page.getByRole("button", { name: "Step 1 generation" });
    for (let generation = 90; generation < divergingGroup.generation; generation++) await step.click();
    await expect(page.getByText(`Habitat · generation ${divergingGroup.generation} / 180`, { exact: true })).toBeVisible();
    await expect(boardReadout).toContainText(`enrolled IDs: ${group.ids.join(", ")}`);
    const liveList = divergingGroup.liveIds.join(", ");
    await expect(boardReadout).toContainText(`live connected IDs: ${liveList}`);
    await expect(board).toHaveAttribute("data-focus-organism-ids", divergingGroup.liveIds.join(","));
    expect(divergingGroup.liveIds).not.toEqual(group.ids);
    await expect(boardReadout).toContainText(`Local events · generation ${divergingGroup.generation}:`);
    expect(errors).toEqual([]);
  });
}

test("no-group, zero-output, and unavailable-score controls come from actual records", async ({ page }) => {
  expect(rows.length, "generated cohort rows must be present").toBeGreaterThan(0);
  expect(noGroupRow, "records must include a world with no enrolled groups").toBeGreaterThanOrEqual(0);
  expect(nullScoreRow, "records must include an unavailable comparison control").toBeGreaterThanOrEqual(0);
  expect(scoredRow, "records must include an estimable score to verify its presentation").toBeGreaterThanOrEqual(0);
  expect(zeroOutput, "records must include a zero-output enrolled group").toBeDefined();
  if (!zeroOutput) throw new Error("Missing actual zero-output group fixture");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/experiment/bonds");
  const cohort = page.getByRole("region", { name: "Recorded generation-90 cohort" });
  const world = cohort.getByLabel("Recorded world");
  const groupSelect = cohort.getByLabel("Enrolled group");
  await world.selectOption(String(zeroOutput.rowIndex));
  await groupSelect.selectOption(String(zeroOutput.groupIndex));
  await expect(cohort).toContainText("0 direct daughter pieces observed by the horizon");
  await expect(cohort).toContainText(statusText(zeroOutput.group.status));
  await world.selectOption(String(noGroupRow));
  await groupSelect.selectOption("-1");
  await expect(cohort).toContainText("No enrolled group selected; there is no group-level daughter output");
  await expect(cohort).toContainText(`${rows[noGroupRow].solitaryAtEnrollment} solitary cells`);
  await world.selectOption(String(nullScoreRow));
  await expect(cohort).toContainText("Unavailable—not zero; there were no eligible pairs to compare.");
  await world.selectOption(String(scoredRow));
  const score = rows[scoredRow].score;
  if (score === null) throw new Error("Expected an estimable score fixture");
  const signed = `${score > 0 ? "+" : ""}${score.toFixed(3)}`;
  const points = `${score > 0 ? "+" : ""}${(score * 100).toFixed(1)}`;
  await expect(cohort).toContainText(`Net pairwise score ${signed} (${points} percentage points net concordance)`);
  await expect(cohort).toContainText("Ties remain in the denominator.");
});

test("the latest replay request wins across cohort and study sections", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/experiment/bonds");
  const cohortButton = page.getByRole("button", { name: "Inspect at generation 90" });
  const studyButton = page.getByRole("button", { name: /After both pieces grew/ });
  // DOM click() bypasses Playwright actionability; wait for both replay controls
  // before dispatching the two competing actions in the same browser task.
  await expect(cohortButton).toBeEnabled();
  await expect(studyButton).toBeEnabled();
  await cohortButton.evaluate(button => {
    (button as HTMLButtonElement).click();
    const study = Array.from(document.querySelectorAll("button")).find(item => item.textContent?.includes("After both pieces grew"));
    if (!study) throw new Error("Bond Study replay control missing");
    study.click();
  });
  await expect(studyButton).toBeEnabled();
  await expect(cohortButton).toBeEnabled();
  await expect(page.getByText("Habitat · generation 133 / 180", { exact: true })).toBeVisible();

  await studyButton.evaluate(button => {
    (button as HTMLButtonElement).click();
    const cohort = Array.from(document.querySelectorAll("button")).find(item => item.textContent === "Inspect at generation 90");
    if (!cohort) throw new Error("Cohort replay control missing");
    cohort.click();
  });
  await expect(studyButton).toBeEnabled();
  await expect(cohortButton).toBeEnabled();
  await expect(page.getByText("Habitat · generation 90 / 180", { exact: true })).toBeVisible();
});

test("a native restart cancels a generation-90 cohort reconstruction", async ({ page }) => {
  await page.goto("/experiment/bonds");
  await page.getByLabel("Experiment seed").fill("29");
  const inspect = page.getByRole("button", { name: "Inspect at generation 90" });
  await inspect.evaluate(button => {
    (button as HTMLButtonElement).click();
    const restart = Array.from(document.querySelectorAll("button")).find(item => item.textContent === "Restart with these settings");
    if (!restart) throw new Error("Restart button missing");
    restart.click();
  });
  await expect(inspect).toBeEnabled();
  await expect(page.getByText("Running settings").locator("..")).toContainText("seed 29");
  await expect(page.getByText("Habitat · generation 0 / 180", { exact: true })).toBeVisible();
});
