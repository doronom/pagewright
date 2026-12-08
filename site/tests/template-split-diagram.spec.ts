import { test, expect, type Page } from '@playwright/test';

// Series part 6 has one static TemplateSplitDiagram: the original framework on the left, Pagewright on the right.
// Runs against the drafts-included build (dist-drafts), like the other article component tests.
const PART_6 = 'articles/from-company-framework-to-template/';

const PANELS = [
  [
    'Original framework',
    'about 560 files',
    'Shared code',
    'engine, business flows, sessions',
    'App 1',
    'App 2',
    'App 3',
    'Which app? Decided in many places',
  ],
  [
    'Pagewright',
    'about 55 files',
    'core/',
    'engine, actions, API layer, auth contract',
    'ClientDefinition',
    'Toolshop',
    'Next app',
    'One folder per app under clients/, core/ untouched',
  ],
];

function diagram(page: Page) {
  return page.getByTestId('template-split-diagram');
}

test('the diagram renders both panels with all their labels', async ({ page }) => {
  await page.goto(PART_6);
  await expect(diagram(page)).toHaveCount(1);
  await expect(diagram(page).locator('svg > text')).toHaveText('A new application touches only its own folder');
  const panels = diagram(page).locator('.tsd-panel');
  await expect(panels).toHaveCount(2);
  for (const [i, labels] of PANELS.entries()) {
    const panel = panels.nth(i);
    await expect(panel).toBeVisible();
    await expect(panel.locator('text')).toHaveText(labels);
  }
});

test.describe('at 360px', () => {
  test.use({ viewport: { width: 360, height: 780 } });

  test('the diagram scrolls sideways inside its container while the page does not', async ({ page }) => {
    await page.goto(PART_6);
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

    const pageOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(pageOverflow, `the page scrolls sideways by ${pageOverflow}px`).toBeLessThanOrEqual(0);
  });

  test('the scroll region is reached with Tab', async ({ page }) => {
    await page.goto(PART_6);
    await expect(diagram(page).getByRole('region')).toHaveAttribute('tabindex', '0');
    let reached = false;
    for (let i = 0; i < 200 && !reached; i++) {
      await page.keyboard.press('Tab');
      reached = await page.evaluate(
        () => document.activeElement === document.querySelector('[data-test="template-split-diagram"] .tsd-scroll'),
      );
    }
    expect(reached).toBe(true);
  });
});
