import { expect, test } from '@playwright/test';

for (const width of [390,1280]) test(`reconstruct a measured group history at ${width}px`, async ({page})=>{
  await page.setViewportSize({width,height:844});
  const api:string[]=[]; await page.route('**/api/**', r=>{api.push(r.request().url());return r.abort();});
  await page.goto('/experiment/bonds');
  const study=page.getByRole('region',{name:'Fragment study'});
  for (const [button,generation,id] of [['Before separation',115,53],['Follow a detached piece',116,97],['After both pieces grew',133,97]] as const) {
    await study.getByRole('button',{name:new RegExp(button)}).click();
    await expect(page.getByText(`Habitat · generation ${generation} / 180`,{exact:true})).toBeVisible();
    const details = page.getByRole('region',{name:'Live bond and event details'});
    await expect(details).toContainText(`Following organism ID ${id}`);
    await expect(details).toContainText(generation === 116 ? 'connected IDs: 97' : /Active bond/);
    await expect(page.getByRole('button',{name:'Resume habitat'})).toBeEnabled();
  }
  await page.getByRole('button',{name:'Resume habitat'}).click();
  await expect(page.getByText('Habitat · generation 134 / 180',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Pause habitat'}).click();
  await study.getByText('Compare the ten matched seeds').click();
  await expect(study.getByRole('row',{name:'inherited scarce 7/10 3/10'})).toBeVisible();
  expect(api).toEqual([]);
});

test('a newer restart wins over a study replay already in progress', async ({page})=>{
  await page.goto('/experiment/bonds');
  await page.getByLabel('Experiment seed').fill('29');
  const stop=page.getByRole('button',{name:/After both pieces grew/});
  await stop.evaluate(button=>{
    // Use the real buttons in the same browser task: replay has started but its
    // first yield cannot return before the player changes their mind.
    (button as HTMLButtonElement).click();
    const restart=Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Restart with these settings');
    if (!restart) throw new Error('Restart missing');
    restart.click();
  });
  // Wait for the old request to finish, not merely for the reset to appear.
  await expect(stop).toBeEnabled();
  await expect(page.getByText('Running settings').locator('..')).toContainText('seed 29');
  await expect(page.getByText('Habitat · generation 0 / 180',{exact:true})).toBeVisible();
  await stop.click(); // No newer action: the same replay still succeeds.
  await expect(page.getByText('Habitat · generation 133 / 180',{exact:true})).toBeVisible();
});
