import { test, expect, type Page } from '@playwright/test';

// The second-client article has one static ChangeFootprintDiagram: a bar per area, with the lines changed there.
// Runs against the drafts-included build (dist-drafts), like the other article component tests.
const ARTICLE = 'articles/second-app-one-change-to-core/';

const ROWS = [
  ['clients/restful-booker/', '11 files, the new application', '367 lines'],
  ['CI workflows and env example', '3 files, shared', '30 lines'],
  ['core/', '2 files, the authHeader hook', '11 lines'],
  ['clients/toolshop/', 'untouched', '0 lines'],
];

function diagram(page: Page) {
  return page.getByTestId('change-footprint-diagram');
}

async function pageOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test('the diagram renders all four rows with their numbers', async ({ page }) => {
  await page.goto(ARTICLE);
  await expect(diagram(page)).toHaveCount(1);
  await expect(diagram(page).locator('svg > text')).toHaveText(
    "Almost every changed line landed in the new client's own folder",
  );
  const groups = diagram(page).locator('svg > g');
  await expect(groups).toHaveCount(ROWS.length);
  for (const [i, labels] of ROWS.entries()) {
    await expect(groups.nth(i)).toBeVisible();
    await expect(groups.nth(i).locator('text')).toHaveText(labels);
  }
  // The bars are proportional: the folder's bar is the longest, and the untouched client has none.
  const bars = await groups.evaluateAll((gs) => gs.map((g) => g.querySelectorAll('rect').length));
  expect(bars).toEqual([2, 2, 2, 1]);
});

test.describe('at 360px', () => {
  test.use({ viewport: { width: 360, height: 780 } });

  test('the diagram scrolls sideways inside its container while the page does not', async ({ page }) => {
    await page.goto(ARTICLE);
    const scroller = diagram(page).getByRole('region');
    await scroller.scrollIntoViewIfNeeded();
    const { scrollWidth, clientWidth } = await scroller.evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(scrollWidth, 'the diagram does not need to scroll').toBeGreaterThan(clientWidth);

    await scroller.focus();
    await expect(scroller).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);

    const overflow = await pageOverflow(page);
    expect(overflow, `the page scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(0);
  });

  test('the scroll region is reached with Tab', async ({ page }) => {
    await page.goto(ARTICLE);
    await expect(diagram(page).getByRole('region')).toHaveAttribute('tabindex', '0');
    let reached = false;
    for (let i = 0; i < 200 && !reached; i++) {
      await page.keyboard.press('Tab');
      reached = await page.evaluate(
        () => document.activeElement === document.querySelector('[data-test="change-footprint-diagram"] .cfd-scroll'),
      );
    }
    expect(reached).toBe(true);
  });

  for (const theme of ['dark', 'light'] as const) {
    test(`all three tables stay inside the page (${theme})`, async ({ page }) => {
      await page.goto('');
      await page.evaluate((t) => localStorage.setItem('theme', t), theme);
      await page.goto(ARTICLE);
      const tables = page.getByTestId('table');
      await expect(tables).toHaveCount(3);
      for (const table of await tables.all()) {
        await table.scrollIntoViewIfNeeded();
        await expect(table).toBeVisible();
        const box = (await table.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(360);
      }
      const overflow = await pageOverflow(page);
      expect(overflow, `the page scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(0);
    });
  }
});
