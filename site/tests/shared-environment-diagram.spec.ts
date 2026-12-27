import { test, expect, type Page } from '@playwright/test';
import { contrastRatio } from './helpers';

// The shared-environments article has one static SharedEnvironmentDiagram: a grid of records, coloured by who created them.
// Runs against the drafts-included build (dist-drafts), like the other article component tests.
const ARTICLE = 'articles/automation-in-shared-environments/';

const EVENTS = [
  ['A deploy lands mid-run', 'forms, tables and flows change'],
  ['Cleanup job, every 3 days', 'deletes businesses, once ours too'],
  ['A silent API change', 'PUT became PATCH'],
];

const LEGEND = [
  'This run',
  'Earlier runs',
  'Developers',
  'Product',
  'Business, customer-facing',
  'Deleted by cleanup',
];

function diagram(page: Page) {
  return page.getByTestId('shared-environment-diagram');
}

test('the diagram renders its title, tiles, ringed lookups, events and legend', async ({ page }) => {
  await page.goto(ARTICLE);
  await expect(diagram(page)).toHaveCount(1);
  await expect(diagram(page).locator('svg > text.sed-title')).toHaveText('One environment, many writers');
  // 7 rows of 14; the legend swatches are inside groups, so they are not counted here.
  await expect(diagram(page).locator('svg > rect.sed-tile')).toHaveCount(98);

  await expect(diagram(page).locator('.sed-ok')).toHaveText('find by transactionId');
  await expect(diagram(page).locator('.sed-bad')).toHaveText('"latest for this business"');
  // The lookup by ID rings a tile of this run; "latest" rings somebody else's.
  for (const [ring, isOwn] of [['.sed-ring-ok', true], ['.sed-ring-bad', false]] as const) {
    await expect(diagram(page).locator(ring)).toHaveCount(1);
    await expect(diagram(page).locator(ring)).toBeVisible();
    const ringed = await diagram(page).locator(ring).evaluate((el) => {
      const rect = el as unknown as SVGRectElement;
      const box = rect.getBBox();
      return Array.from(rect.ownerSVGElement!.querySelectorAll<SVGRectElement>('rect.sed-tile'))
        .filter((tile) => {
          const t = tile.getBBox();
          return t.x >= box.x && t.x + t.width <= box.x + box.width && t.y >= box.y && t.y + t.height <= box.y + box.height;
        })
        .map((tile) => tile.classList.contains('sed-run'));
    });
    expect(ringed, `${ring} surrounds one tile`).toEqual([isOwn]);
  }

  const events = diagram(page).locator('svg > g:has(.sed-event)');
  await expect(events).toHaveCount(EVENTS.length);
  for (const [i, labels] of EVENTS.entries()) {
    await expect(events.nth(i)).toBeVisible();
    await expect(events.nth(i).locator('text')).toHaveText(labels);
  }

  const legend = diagram(page).locator('svg > g:has(.sed-legend)');
  await expect(legend.locator('text')).toHaveText(LEGEND);
  await expect(legend.locator('rect.sed-tile')).toHaveCount(LEGEND.length);
});

// The legend's colours carry meaning, so its swatches need the 3:1 of WCAG 1.4.11. An outlined swatch is
// measured by its outline, a plain one by its fill.
test('the legend swatches meet 3:1 in both themes', async ({ page }) => {
  await page.goto(ARTICLE);
  const rows: string[] = [];
  const failures: string[] = [];
  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
    const swatches = await diagram(page)
      .locator('svg > g:has(.sed-legend)')
      .evaluateAll((groups) => {
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
        const hex = (color: string): string => {
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, 1, 1);
          const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
          return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
        };
        return groups.map((group) => {
          const style = getComputedStyle(group.querySelector('rect')!);
          return {
            label: group.querySelector('text')!.textContent,
            color: hex(style.stroke === 'none' ? style.fill : style.stroke),
            bg: hex(getComputedStyle(group.closest('.sed-scroll')!).backgroundColor),
          };
        });
      });
    expect(swatches).toHaveLength(6);
    for (const s of swatches) {
      const ratio = contrastRatio(s.color, s.bg);
      const line = `${theme.padEnd(5)} ${s.color} on ${s.bg} ${ratio.toFixed(2)}:1  ${s.label}`;
      rows.push(line);
      if (ratio < 3) failures.push(line);
    }
  }
  console.log(`\nLegend swatches (non-text = 3:1)\n${rows.join('\n')}`);
  await test.info().attach('shared-environment-legend-contrast.txt', { body: rows.join('\n'), contentType: 'text/plain' });
  expect(failures, failures.join('\n')).toEqual([]);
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

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `the page scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(0);
  });

  test('the scroll region is reached with Tab', async ({ page }) => {
    await page.goto(ARTICLE);
    await expect(diagram(page).getByRole('region')).toHaveAttribute('tabindex', '0');
    let reached = false;
    for (let i = 0; i < 200 && !reached; i++) {
      await page.keyboard.press('Tab');
      reached = await page.evaluate(
        () => document.activeElement === document.querySelector('[data-test="shared-environment-diagram"] .sed-scroll'),
      );
    }
    expect(reached).toBe(true);
  });
});
