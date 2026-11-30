import { test, expect } from "@playwright/test";

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
  test(`native bond release and detached follow at ${viewport.width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.route("**/api/**", route => route.abort());
    const errors: string[] = [], apiRequests: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => { if (new URL(request.url()).pathname.startsWith("/api/")) apiRequests.push(request.url()); });
    await page.goto("/");
    await page.getByRole("link", {name:"Explore bond habitat",exact:true}).click();
    await expect(page.getByRole("heading", { name: "Bond habitat" })).toBeVisible();
    const board = page.getByRole("application", { name: /50 by 50 habitat board/ });
    const boardDetails = page.getByRole("region", { name: "Live bond and event details" });
    const step = page.getByRole("button", { name: "Step 1 generation" });
    await expect(board).toBeInViewport({ ratio: 1 });
    await expect(boardDetails).toBeInViewport();

    // Reject both invalid seeds without changing the running world.
    await page.getByLabel("Experiment seed").fill("");
    await page.getByRole("button", { name: "Restart with these settings" }).click();
    await expect(page.getByRole("complementary").getByRole("status")).toContainText("Seed must be a non-negative whole number");
    await expect(page.getByText("Pending settings").locator("..")).toContainText("empty · unapplied");
    await page.getByLabel("Experiment seed").fill("4294967297");
    await page.getByRole("button", { name: "Restart with these settings" }).click();
    await expect(page.getByText("Running settings").locator("..")).toContainText("seed 1847");
    await page.getByLabel("Experiment seed").fill("1");
    await page.getByLabel("Food").selectOption("scarce");
    await page.getByRole("button", { name: "Restart with these settings" }).click();

    // Seed 1 has a live edge at generation 23 and releases that selected edge
    // at generation 31 on the same native step that forms another bond.
    for (let generation = 0; generation < 23; generation++) await step.click();
    await expect(page.getByTestId("bond-count")).not.toHaveText("0");
    const pixels = await board.evaluate(node => {
      const canvas = node as HTMLCanvasElement, ctx = canvas.getContext("2d")!;
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height); let count = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] > 190 && data[i + 1] > 95 && data[i + 1] < 205 && data[i + 2] < 100 && data[i + 3] > 200) count++;
      return count;
    });
    expect(pixels).toBeGreaterThan(0);

    // Select a connected endpoint using the board's native keyboard navigation.
    await board.focus();
    let bondText = "";
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press("ArrowRight");
      bondText = await boardDetails.innerText();
      if (bondText.includes("Active bond")) break;
    }
    expect(bondText).toContain("Active bond");
    expect(bondText).toMatch(/Actual propensity · parent #\d+: (?:\d+|unavailable)\/255 · daughter #\d+: (?:\d+|unavailable)\/255/);
    const pair = bondText.match(/Active bond (\d+) → (\d+)/);
    expect(pair).not.toBeNull();
    const [parent, daughter] = pair!.slice(1);
    await expect(boardDetails).toContainText(/Local events · generation \d+/);
    await page.screenshot({ path: testInfo.outputPath(`bond-habitat-${viewport.width}-bond.png`) });

    // Only advance the native world; wait for this selected edge's stochastic release.
    let released = false, releaseDetails = "";
    for (let generation = 0; generation < 10; generation++) {
      await step.click();
      const details = await boardDetails.innerText();
      if (details.includes(`Bond release: ${parent} → ${daughter}`) || details.includes(`Bond release: ${daughter} → ${parent}`)) { released = true; releaseDetails = details; break; }
    }
    expect(released, `selected edge ${parent}→${daughter} did not release natively`).toBe(true);
    expect(releaseDetails).toContain("Bond formed:");
    expect(Number(await page.getByTestId("bond-count").innerText())).toBeGreaterThan(0);
    const follow = page.getByRole("button", { name: new RegExp(`^Follow #(?:${parent}|${daughter})$`) }).first();
    await expect(follow).toBeVisible();
    await expect(boardDetails).toContainText(`Released bond ${parent} → ${daughter}`);
    await page.screenshot({ path: testInfo.outputPath(`bond-habitat-${viewport.width}-native-release.png`) });
    await follow.click();
    await expect(boardDetails).toContainText(/Following organism ID/);

    // Pending and running controls remain explicitly distinguishable.
    await page.getByLabel("Bond mode").selectOption("off");
    await expect(page.getByText("Pending settings").locator("..")).toContainText("off · scarce · seed 1 · unapplied");
    await page.getByRole("button", { name: "Restart with these settings" }).click();
    await expect(page.getByTestId("bond-count")).toHaveText("0");
    await step.click();
    await expect(page.getByTestId("bond-count")).toHaveText("0");
    expect(errors).toEqual([]);
    expect(apiRequests).toEqual([]);
  });
}