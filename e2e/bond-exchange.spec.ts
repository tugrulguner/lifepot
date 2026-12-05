import { expect, test } from "@playwright/test";

test.describe("bond exchange microscope", () => {
  test("runs a paired world, distinguishes transfer history from live bonds, and stays usable on phone", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/experiment/bonds/exchange");
    await expect(page.getByRole("heading", { name: /energy exchange/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /step/i }).first()).toBeVisible();
    await expect(page.getByText(/control world/i)).toBeVisible();
    await expect(page.getByText(/last pass transfers.*previous pass only/i)).toBeVisible();
    const generation = page.getByTestId("exchange-generation");
    await expect(generation).toHaveText("0");
    await page.getByRole("button", { name: /step both/i }).click();
    await expect(generation).toHaveText("1");
    await page.getByRole("button", { name: /play both/i }).click();
    await expect(generation).toHaveText(/^[2-9]|[1-9][0-9]+$/);
    await page.getByRole("button", { name: /pause both/i }).click();
    const pausedAt = await generation.textContent();
    await page.waitForTimeout(1100);
    await expect(generation).toHaveText(pausedAt ?? "");
    await expect(page.getByTestId("exchange-active-bonds")).toBeVisible();
    await expect(page.getByRole("heading", { name: /last pass transfers/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /find next actual transfer/i })).toBeVisible();
    await page.getByRole("button", { name: /find next actual transfer/i }).click();
    await expect(page.getByTestId("exchange-transfer-count")).not.toHaveText("0");
    await expect(page.getByText(/actual transfer.*generation/i)).toBeVisible();
    const exchangeArm = page.getByRole("region", { name: "Exchange world" });
    await exchangeArm.getByRole("button", { name: /#\d+/ }).first().click();
    await expect(exchangeArm.getByTestId("exchange-connected-cells")).not.toHaveText("0");
    await expect(exchangeArm.getByText(/connected IDs \d+, \d+/)).toBeVisible();

    await page.goto("about:blank");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/experiment/bonds/exchange");
    await expect(page.getByRole("heading", { name: /energy exchange/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /step both/i })).toBeInViewport({ ratio: 1 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow).toBe(false);
    await page.getByRole("button", { name: /step both/i }).click();
    await expect(page.getByTestId("exchange-generation")).toHaveText("1");
  });

  for (const width of [390, 1280]) test(`shows the measured transfer and keeps follows branch-local at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height:844});
    await page.goto('/experiment/bonds/exchange');
    await page.getByRole('button',{name:/find.*actual transfer/i}).click();
    const exchange = page.getByRole('region',{name:'Exchange world',exact:true});
    const control = page.getByRole('region',{name:'Control world',exact:true});
    await expect(exchange.getByRole('img',{name:/transfer from #3 to #7 at generation 16/i})).toBeVisible();
    if (width === 390) {
      await expect(exchange.getByRole('img',{name:/transfer from #3 to #7/i})).toBeInViewport({ratio:1});
      await expect(exchange.getByRole('img',{name:/current bonded structure/i})).toBeInViewport({ratio:1});
    }
    await expect(exchange.getByText(/largest group now/i)).toBeVisible();
    await exchange.getByRole('button',{name:'#3',exact:true}).click();
    await expect(exchange.getByText(/connected IDs 3, 7/)).toBeVisible();
    await expect(exchange.getByRole('img',{name:'Current bonded structure: 2 cells, 1 bond, centered on #3'})).toBeVisible();
    await expect(control.getByText(/select a cell to follow/i)).toBeVisible();
    await page.getByRole('button',{name:/restart pair/i}).click();
    await expect(exchange.getByRole('img',{name:/transfer from/i})).toHaveCount(0);
  });
  test('compares final connected sizes for the applied seed, not an unsubmitted seed edit', async ({page}) => {
    await page.goto('/experiment/bonds/exchange');
    const ex=page.getByRole('region',{name:'Exchange world',exact:true}), co=page.getByRole('region',{name:'Control world',exact:true});
    for (const [seed,actual,native] of [[29,11,8],[83,10,15]]) {
      await page.getByLabel('Shared seed').fill(String(seed));
      await page.getByRole('button',{name:'Restart pair'}).click();
      await page.getByLabel('Shared seed').fill('101');
      await expect(page.getByTestId('active-seed')).toHaveText(String(seed));
      await page.getByRole('button',{name:'Compare final groups'}).click();
      await expect(page.getByTestId('exchange-generation')).toHaveText('180');
      await expect(ex.getByTestId('largest-group')).toHaveText(String(actual));
      await expect(co.getByTestId('largest-group')).toHaveText(String(native));
      await ex.getByRole('button',{name:'Inspect largest structure'}).click();
      await expect(ex.getByRole('img',{name:new RegExp(`Current bonded structure: ${actual} cells`)})).toBeVisible();
    }
  });
  test('distinguishes the final pass from lifetime transfers and exposes every recorded row', async ({page}) => {
    await page.goto('/experiment/bonds/exchange');
    await page.getByRole('button',{name:'Compare final groups'}).click();
    const ledger=page.getByRole('region',{name:'Transfer ledger'});
    await expect(ledger.getByText('182 transfers in the last pass')).toBeVisible();
    await expect(ledger.getByRole('listitem')).toHaveCount(12);
    await ledger.getByRole('button',{name:'Show all 182 transfers'}).click();
    await expect(ledger.getByRole('listitem')).toHaveCount(182);
    await ledger.getByRole('button',{name:'Show first 12'}).click();
    await expect(ledger.getByRole('listitem')).toHaveCount(12);
  });
  test('finding no later transfer does not erase earlier transfers when the pair stops early', async ({page}) => {
    await page.goto('/experiment/bonds/exchange');
    await page.getByRole('combobox',{name:/food/i}).selectOption('scarce');
    await page.getByLabel('Shared seed').fill('13');
    await page.getByRole('button',{name:'Restart pair'}).click();
    const seek=page.getByRole('button',{name:'Find next actual transfer'});
    for(let i=0;i<6;i++) await seek.click();
    await expect(page.getByTestId('exchange-transfer-count')).toHaveText('6 total');
    await seek.click();
    await expect(page.getByRole('status').first()).toContainText('No further transfer');
    await expect(page.getByTestId('exchange-transfer-count')).toHaveText('6 total');
    await expect(seek).toBeDisabled();
  });
  test("is discoverable from the existing bond habitat introduction", async ({ page }) => {
    await page.goto("/experiment/bonds");
    await page.getByRole("link", { name: /energy exchange microscope/i }).click();
    await expect(page).toHaveURL(/\/experiment\/bonds\/exchange$/);
    await expect(page.getByRole("heading", { name: /energy exchange/i })).toBeVisible();
  });
});
