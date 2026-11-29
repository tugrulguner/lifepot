import { expect, test, type Page } from "@playwright/test";
import { deterministicSetup, hashSetupRequest } from "../src/game/setup";
import { councilSetup, councilDecision } from "./council-fixture";
import { GRID_SIZE, stepSimulation, type SimulationState } from "../src/game/world";
import { presetWorld } from "./preset-world";

const answers = {
  world: "Rich mineral pools clustered in a few oases",
  threat: "Toxic waves sweep across the world in pulses",
  reward: "Replicate quickly, even if individuals live shorter lives.",
};

async function answerSetupWithKeyboard(page: Page) {
  await page.getByRole("textbox", { name: "What exists in your world?" }).fill(answers.world);
  await page.keyboard.press("Enter");
  await page.getByRole("textbox", { name: "What threatens life here?" }).fill(answers.threat);
  await page.keyboard.press("Enter");
  await page.getByRole("textbox", { name: "What should evolution favor?" }).fill(answers.reward);
  await page.keyboard.press("Enter");
}

async function acceptSetupFixture(page: Page) {
  let calls = 0;
  await page.route("**/api/judge", async route => {
    calls++;
    await route.fulfill({ json: {
      config: deterministicSetup(answers), source: "jev", requestHash: hashSetupRequest(answers), model: "declared-browser-fixture",
      fidelity: { verdict: "approve", model: "declared-browser-fixture", usage: { input_tokens: 1, output_tokens: 1 } },
    } });
  });
  return () => calls;
}

async function expectModePotLinkFitsViewport(page: Page) {
  const feedback = page.locator(".family-compact-home .family-feedback");
  await expect(feedback).toBeVisible();
  await expect(feedback).toHaveAttribute("target", "_blank");
  await expect(feedback).toHaveAttribute("rel", "noopener noreferrer");
  expect(new URL((await feedback.getAttribute("href"))!).pathname).toBe("/tugrulguner/lifepot/issues/new");
  const menuButton = page.getByRole("button", { name: "Menu", exact: true });
  await menuButton.focus();
  await page.keyboard.press("Enter");
  await expect(menuButton).toHaveAttribute("aria-expanded", "true");
  const menu = page.getByRole("region", { name: "Menu", exact: true });
  const link = menu.getByRole("link", { name: "ModePot", exact: true });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "https://modepot.io/");
  for (const target of [feedback, link]) {
    const bounds = await target.evaluate((node) => {
      const r = node.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { width: r.width, height: r.height, left: r.left, right: r.right, top: r.top, bottom: r.bottom, viewportWidth: innerWidth, viewportHeight: innerHeight, hit: hit === node || node.contains(hit) };
    });
    expect(bounds.width).toBeGreaterThanOrEqual(44);
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.left).toBeGreaterThanOrEqual(0);
    expect(bounds.right).toBeLessThanOrEqual(bounds.viewportWidth);
    expect(bounds.top).toBeGreaterThanOrEqual(0);
    expect(bounds.bottom).toBeLessThanOrEqual(bounds.viewportHeight);
    expect(bounds.hit).toBe(true);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(menuButton).toBeFocused();
  await expect(feedback).toBeVisible();
}

test("mobile simulation keeps every stat label and value inside the viewport", async ({ page }) => {
  for (const viewport of [{ width: 320, height: 390 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.route("**/api/judge", (route) => route.abort());
    await page.goto("/experiment");
    await page.getByRole("button", { name: "Explore deterministic preset" }).click();
    await page.getByRole("button", { name: /Seed ecosystem/ }).click();
    await expect(page.getByRole("img", { name: /ecosystem generation/i })).toBeVisible();
    await expect(page.getByTestId("generation")).not.toHaveText("0 / 180", { timeout: 5_000 });
    await expect(page.locator(".stat").filter({ visible: true })).toHaveCount(8);
    const measurements = await page.locator(".stats-strip").evaluate((strip) => {
      const bounds = (element: Element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: rect.width, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth };
      };
      return {
        viewport: innerWidth,
        root: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        strip: bounds(strip),
        stats: Array.from(strip.querySelectorAll(".stat"))
          .filter((stat) => stat.getClientRects().length > 0)
          .map((stat) => ({
            label: bounds(stat.querySelector("span")!),
            value: bounds(stat.querySelector("strong")!),
          })),
      };
    });
    expect(measurements.root).toBeLessThanOrEqual(viewport.width);
    expect(measurements.body).toBeLessThanOrEqual(viewport.width);
    for (const stat of measurements.stats) {
      expect(stat.label.left).toBeGreaterThanOrEqual(measurements.strip.left);
      expect(stat.label.right).toBeLessThanOrEqual(measurements.strip.right);
      expect(stat.value.left).toBeGreaterThanOrEqual(measurements.strip.left);
      expect(stat.value.right).toBeLessThanOrEqual(measurements.strip.right);
    }
    await page.screenshot({ path: `test-results/simulation-${viewport.width}-running.png`, fullPage: true });
    if (viewport.width !== 1440) {
      await page.getByRole("button", { name: "Pause" }).click();
      await page.screenshot({ path: `test-results/simulation-${viewport.width}-paused.png`, fullPage: true });
    }
  }
});

test("live inspector compares a known fixed-starter offspring with its living parent", async ({ page }) => {
  await page.route("**/api/**", route => route.abort());
  const initial = presetWorld();
  let expected: SimulationState = initial;
  let targetGeneration = 0;
  let childCell = -1;
  let parentCell = -1;
  for (let generation = 1; generation <= 60 && childCell < 0; generation++) {
    expected = stepSimulation(expected);
    for (let child = 0; child < expected.guild.length; child++) {
      const parent = expected.guild.findIndex((alive, cell) => Boolean(alive) && expected.organismId[cell] === expected.parentId[child]);
      if (expected.guild[child] && expected.parentId[child] && parent >= 0) {
        childCell = child; parentCell = parent; targetGeneration = generation; break;
      }
    }
  }
  expect(childCell, "fixed starter must produce a living parent/offspring pair").toBeGreaterThanOrEqual(0);
  const offspringId = expected.organismId[childCell];
  const parentId = expected.organismId[parentCell];
  console.info(`Family fixture: generation ${targetGeneration}, offspring #${offspringId}, living parent #${parentId}, cells ${childCell}/${parentCell}`);
  const traits = ["Metabolism", "Fecundity", "Mobility", "Defense", "Sensing"];
  const differences = traits.flatMap((label, axis) => {
    const p = expected.traits[parentCell * 5 + axis], c = expected.traits[childCell * 5 + axis];
    return p === c ? [] : [{ label, p, c, delta: c - p }];
  });

  await page.goto("/experiment");
  await page.getByRole("button", { name: "Explore deterministic preset" }).click();
  await page.getByLabel("World policy", { exact: true }).selectOption("fixed");
  await page.getByRole("button", { name: /Seed ecosystem/ }).click();
  await expect(page.getByRole("img", { name: /ecosystem generation/i })).toBeVisible();
  await page.getByRole("button", { name: "Pause" }).click();
  const step = page.getByRole("button", { name: "Step one generation" });
  for (let generation = 0; generation < targetGeneration; generation++) await step.click();
  await expect(page.getByTestId("generation")).toHaveText(`${targetGeneration} / 180`);
  await page.getByRole("button", { name: "Inspect a living organism" }).click();
  const board = page.locator("canvas.life-canvas");
  const bounds = await board.boundingBox();
  if (!bounds) throw new Error("Habitat canvas is not visible");
  await board.click({ position: { x: 18 + ((childCell % GRID_SIZE) + .5) * ((bounds.width - 36) / GRID_SIZE), y: 18 + (Math.floor(childCell / GRID_SIZE) + .5) * ((bounds.height - 36) / GRID_SIZE) } });
  const details = page.locator(".organism-details");
  await details.locator("summary").click();
  await expect(details.locator(".creature-facts div").nth(0).locator("dd")).toHaveText(`#${offspringId}`);
  await expect(details.locator(".creature-facts div").nth(1).locator("dd")).toHaveText(`#${parentId}`);
  await expect(details).toContainText("Observed this tick: birth");
  const comparison = page.getByRole("region", { name: "Inherited trait comparison" });
  await expect(comparison).toContainText(`living parent #${parentId}`);
  if (differences.length) {
    for (const item of differences) await expect(comparison).toContainText(`${item.label}: parent ${item.p} → offspring ${item.c} (${item.delta > 0 ? "+" : ""}${item.delta})`);
  } else {
    await expect(comparison).toContainText("no measured inherited trait differences");
  }
  await expect(comparison).not.toContainText(/Energy.*parent|Age.*parent/);
});

test("deterministic preset enters the existing review and simulation without judge calls", async ({ page }) => {
  let judgeCalls = 0;
  await page.route("**/api/judge", async (route) => { judgeCalls += 1; await route.abort(); });
  await page.goto("/experiment");
  await page.getByRole("button", { name: "Explore deterministic preset" }).click();
  await expect(page.getByRole("heading", { name: "World conditions" })).toBeVisible();
  await expect(page.getByTestId("interpreter-source")).toHaveText("Deterministic fallback");
  await page.getByRole("button", { name: /Seed ecosystem/ }).click();
  await expect(page.getByRole("img", { name: /ecosystem generation/i })).toBeVisible();
  await expect(page.getByTestId("generation")).not.toHaveText("0 / 180", { timeout: 5_000 });
  expect(judgeCalls).toBe(0);
});

test("explains the bounded Jev-to-simulation flow on the first question", async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 390 }, { width: 320, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.route("**/api/judge", (route) => route.abort());
    await page.goto("/experiment");

    await expect(page.getByText("QUESTION 1 / 3")).toBeVisible();
    await expect(page.getByRole("heading", { name: "What exists in your world?" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "What exists in your world?" })).not.toBeFocused();
    // Native autofocus scrolls asynchronously; assert after the browser has settled.
    await page.waitForTimeout(300);
    await page.locator(".setup-intro summary").click();
    const explanation = page.locator(".setup-intro > p").filter({ hasText: "Three answers shape your world" });
    await expect(explanation).toBeVisible();
    await expect(explanation).toContainText("In adaptive worlds, Jev responds to the ecology");
    await expect(explanation).toContainText("not direct control of individual organisms");
    await expect(explanation).toContainText("Replay reuses recorded decisions without asking Jev again");
    await expect(explanation).toContainText("the fallback abstains from new intervention");
    await expect(page.getByText(/not a biological forecast/i)).toBeVisible();
    const about = page.getByRole("link", { name: /About LifePot/i });
    await expect(about).toHaveAttribute("href", "https://github.com/tugrulguner/lifepot/tree/main/docs");
    await expect(about).toHaveAttribute("target", "_blank");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator(".setup-intro summary").click();
    await page.getByRole("heading", { name: "What exists in your world?" }).scrollIntoViewIfNeeded();
    const headerBounds = await page.locator(".family-header").boundingBox();
    const headingBounds = await page.getByRole("heading", { name: "What exists in your world?" }).boundingBox();
    expect(headerBounds).not.toBeNull();
    expect(headingBounds).not.toBeNull();
    expect(headingBounds!.y).toBeGreaterThanOrEqual(headerBounds!.y + headerBounds!.height);
    if (viewport.height >= 600) {
      const continueButton = page.getByRole("button", { name: "Continue" });
      await expect(continueButton).toBeVisible();
      const buttonBounds = await continueButton.boundingBox();
      expect(buttonBounds).not.toBeNull();
      expect(buttonBounds!.y).toBeGreaterThanOrEqual(0);
      expect(buttonBounds!.y + buttonBounds!.height).toBeLessThanOrEqual(viewport.height);
    }
    await page.screenshot({ path: `test-results/onboarding-${viewport.width}.png`, fullPage: true });
  }
});

test("links every game stage back to ModePot on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await acceptSetupFixture(page);
  await page.goto("/experiment");
  await expectModePotLinkFitsViewport(page);
  await answerSetupWithKeyboard(page);
  await expectModePotLinkFitsViewport(page);
  await page.getByRole("button", { name: /Seed ecosystem/ }).click();
  await expectModePotLinkFitsViewport(page);
});

test("keyboard setup seeds a visibly advancing cellular world and pause stops it", async ({ page }) => {
  let judgeCalls = 0;
  await page.route("**/api/judge", async (route) => {
    judgeCalls += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        config: deterministicSetup(answers),
        source: "jev",
        requestHash: hashSetupRequest(answers),
        model: "declared-browser-fixture",
        fidelity: { verdict: "approve", model: "declared-browser-fixture", usage: { input_tokens: 1, output_tokens: 1 } },
      }),
    });
  });

  await page.goto("/experiment");
  await answerSetupWithKeyboard(page);
  await expect(page.getByRole("heading", { name: "World conditions" })).toBeVisible();
  await expect(page.getByLabel("Validated world rules")).toContainText("Species A");
  await page.getByRole("button", { name: /Seed ecosystem/ }).click();

  const canvas = page.getByRole("img", { name: /ecosystem generation/i });
  await expect(canvas).toBeVisible();
  await expect(page.getByTestId("generation")).not.toHaveText("0 / 180", { timeout: 5_000 });
  await expect(page.getByTestId("prey")).toContainText(/\d+/);
  await expect(page.getByTestId("predators")).toContainText(/\d+/);
  await expect(page.getByTestId("births")).toContainText(/\d+/);
  await expect(page.getByTestId("deaths")).toContainText(/\d+/);
  await expect(page.getByRole("heading", { name: "World observatory" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Lineages" })).toBeVisible();
  await expect(page.getByText("Species A", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What’s changing" })).toBeVisible();
  expect(judgeCalls).toBe(1);

  await page.getByRole("button", { name: "Pause" }).click();
  const pausedAt = await page.getByTestId("generation").textContent();
  await page.waitForTimeout(700);
  await expect(page.getByTestId("generation")).toHaveText(pausedAt ?? "");
  await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();
});

test.describe.serial("share a second world after the pond example", () => {
  let page: Page, copied: string;
  let pond: Awaited<ReturnType<typeof finish>>, second: typeof pond;
  test.afterAll(async () => { await page?.context().close(); });
  let apiCalls = 0;
  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, reducedMotion: "reduce" });
    page = await context.newPage();
    await context.route("**/api/**", route => { apiCalls++; return route.abort(); });
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  });
  async function finish(world: Page) {
    await world.getByRole("button", { name: "Pause", exact: true }).click();
    await world.getByRole("button", { name: "Step one generation" }).evaluate(async button => {
      for (let n = 0; n < 180 && button.isConnected; n++) {
        (button as HTMLButtonElement).click();
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    });
    const results = world.getByRole("region", { name: "Run results", exact: true });
    await expect(results).toBeVisible();
    const endpoint = await world.locator("canvas.life-canvas").getAttribute("aria-label");
    expect(endpoint).toMatch(/^Ecosystem generation \d+; \d+ organisms$/);
    const totals = (await results.innerText()).match(/cumulative births: \d+; deaths: \d+; kills: \d+/)?.[0];
    expect(totals).toBeTruthy();
    return { endpoint, totals };
  }
  test("finish the bundled example", async () => {
    await page.goto("/play/example");
    pond = await finish(page);
  });
  test("play a different world in the same tab and copy its link", async () => {
    await page.getByRole("button", { name: "New world", exact: true }).click();
    await page.getByRole("button", { name: "Use a starter world instead", exact: true }).click();
    await page.getByRole("button", { name: "Preview Hunters and prey" }).click();
    await page.getByRole("button", { name: "Review this world", exact: true }).click();
    await page.getByRole("button", { name: /Seed ecosystem/ }).click();
    // Hold compression through the copy click. The second world must be shareable
    // immediately, without waiting for the stream or reusing the example link.
    await page.evaluate(() => {
      Object.defineProperty(window, "CompressionStream", { configurable: true, value: class extends TransformStream {
        constructor() { super({ transform: () => new Promise<void>(() => {}) }); }
      } });
    });
    second = await finish(page);
    expect(second).not.toEqual(pond);
    await page.getByRole("button", { name: "Copy challenge link" }).click();
    // Do not release compression: the actual clipboard must already be usable.
    await expect(page.getByText("Replay link copied")).toBeVisible();
    copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(copied).pathname).toBe("/experiment");
    expect(new URL(copied).search).toBe("");
    expect(new URL(copied).hash).toMatch(/^#replay=(?!z1\.)[A-Za-z0-9_-]+$/);
  });
  test("the copied link replays the second outcome in a fresh tab", async () => {
    const recipient = await page.context().newPage();
    let exampleRequests = 0;
    await recipient.route("**/example-world.json", route => { exampleRequests++; return route.abort(); });
    await recipient.emulateMedia({ reducedMotion: "reduce" });
    await recipient.goto(copied);
    await expect(recipient.getByText("Exact recorded replay · no inference")).toBeVisible();
    expect(await finish(recipient)).toEqual(second);
    expect(exampleRequests).toBe(0);
    expect(apiCalls).toBe(0);
  });
});

test("copied replay opens at generation zero and never calls the judge", async ({ page, context }) => {
  // Serialization/replay contract: retain the full real-engine trajectory without
  // decorative event-animation work. Normal-motion playback has separate coverage.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await acceptSetupFixture(page);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/experiment");
  await answerSetupWithKeyboard(page);
  await page.getByRole("button", { name: /Seed ecosystem/ }).click();
  await page.getByRole("combobox", { name: "Playback speed" }).selectOption("fast");
  await expect(page.getByRole("region", { name: "Run results", exact: true }).getByRole("heading", { name: /No organisms remain|Observation complete/ })).toBeVisible({ timeout: 90_000 });
  await page.getByRole("button", { name: "Copy challenge link" }).click();
  // The link is compressed before it is written, so wait for the confirmation.
  await expect(page.getByText("Replay link copied")).toBeVisible();
  const replayUrl = await page.evaluate(() => navigator.clipboard.readText());
  expect(replayUrl).toContain("#replay=z1.");
  expect(replayUrl.length).toBeLessThan(6000);

  let replayJudgeCalls = 0;
  const replayPage = await context.newPage();
  await replayPage.route("**/api/judge", async (route) => {
    replayJudgeCalls += 1;
    await route.abort();
  });
  await replayPage.goto(replayUrl);
  await expect(replayPage.getByTestId("generation")).toHaveText("0 / 180");
  await expect(replayPage.getByRole("img", { name: /ecosystem generation/i })).toBeVisible();
  await expect(replayPage.getByTestId("generation")).not.toHaveText("0 / 180", { timeout: 5_000 });
  expect(replayJudgeCalls).toBe(0);
});

for (const viewport of [{ width: 1280, height: 633 }, { width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
  test(`observatory never covers the board at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await acceptSetupFixture(page);
    await page.clock.install();
    await page.goto("/experiment");
    await answerSetupWithKeyboard(page);
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await page.getByRole("button", { name: /Seed ecosystem/ }).click();
    await expect(page.getByText("Collecting history", { exact: true })).toBeVisible();
    const board = page.getByRole("img", { name: /ecosystem generation/i });
    const panel = page.getByRole("complementary", { name: "World observatory panel" });
    const boardBox = await board.boundingBox();
    const panelBox = await panel.boundingBox();
    expect(boardBox).not.toBeNull();
    expect(panelBox).not.toBeNull();
    if (!boardBox || !panelBox) throw new Error("Missing workspace surfaces");
    if (viewport.width > 1000) {
      expect(panelBox.x).toBeGreaterThanOrEqual(boardBox.x + boardBox.width);
      expect(boardBox.width).toBeGreaterThanOrEqual(300);
    } else expect(panelBox.y).toBeGreaterThanOrEqual(boardBox.y + boardBox.height);
    for (const selector of [".stats-strip", ".controls", ".ticker", ".decision-overlay", ".legend"]) {
      const box = await page.locator(selector).boundingBox();
      expect(box).not.toBeNull();
      if (!box) throw new Error(`Missing ${selector}`);
      expect(box.y + box.height <= boardBox.y || box.y >= boardBox.y + boardBox.height).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.clock.runFor(1000);
    await expect(page.getByRole("img", { name: "Population history", exact: true })).toBeVisible();
    await expect(page.getByText("Collecting history", { exact: true })).toHaveCount(0);
    await page.getByRole("tab", { name: "Lineages" }).click();
    await expect(page.getByText("Heritable phenotype")).toBeVisible();
    await page.screenshot({ path: `test-results/lifepot-${viewport.width}.png`, fullPage: true });
  });
}

test("graph preview and runtime show bound species policies, not legacy cohort defaults", async ({ page }) => {
  await page.route("**/api/judge", async route => {
    const request = route.request().postDataJSON();
    return route.fulfill({ json: request.kind === "evolution" ? await councilDecision(request.summary) : await councilSetup(answers) });
  });
  await page.goto("/experiment");
  await answerSetupWithKeyboard(page);
  const rules = page.getByLabel("Validated world rules");
  await expect(rules).toContainText("Omnivore");
  await expect(rules).toContainText("Stability");
  await expect(rules).toContainText("neutral");
  await page.getByRole("button", { name: /Seed ecosystem/ }).click();
  await page.getByRole("combobox", { name: "Playback speed" }).selectOption("fast");
  const policies = page.getByLabel("Species birth policies");
  await expect(policies).toContainText("Next births: Armored", { timeout: 15000 });
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(policies).toContainText("Next births: Pursuit");
  await expect(policies).toContainText("Species B · Omnivore");
  await expect(policies).not.toContainText("Next births: Ambush");
  await page.screenshot({ path: "test-results/lifepot-species-policies.png", fullPage: true });
});

test("setup continues safely when the interpreter is offline", async ({ page }) => {
  await page.route("**/api/judge", (route) => route.abort());
  await page.goto("/experiment");
  await answerSetupWithKeyboard(page);
  await expect(page.getByRole("heading", { name: "World conditions" })).toBeVisible();
  await expect(page.getByLabel("Validated world rules")).toContainText("Species A");
});
