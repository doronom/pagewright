import { test, expect, type Locator, type Page } from '@playwright/test';

// Series part 5 has two static WorkflowGraph figures: the stage 4 run first, the final workflow second.
// Runs against the drafts-included build (dist-drafts), like the other article component tests.
const PART_5 = 'articles/ci-cd-and-observability/';
const GRAPHS = [
  { name: 'stage 4', index: 0, jobs: 17, edges: 54 },
  { name: 'final', index: 1, jobs: 20, edges: 59 },
] as const;

function graph(page: Page, index: number): Locator {
  return page.locator('figure.wfg').nth(index);
}

test('the article has the two workflow graphs, stage 4 first', async ({ page }) => {
  await page.goto(PART_5);
  await expect(page.locator('figure.wfg')).toHaveCount(2);
  await expect(graph(page, 0).locator('figcaption')).toHaveText(/^Stage 4, at 24-25 minutes/);
});

for (const { name, index, jobs, edges } of GRAPHS) {
  test(`the ${name} graph renders ${jobs} jobs and ${edges} edges`, async ({ page }) => {
    await page.goto(PART_5);
    const figure = graph(page, index);
    await expect(figure.locator('.wfg-job')).toHaveCount(jobs);
    await expect(figure.locator('.wfg-edges path')).toHaveCount(edges);
    await expect(figure.getByRole('region')).toHaveAttribute('tabindex', '0');
  });
}

test('no edge in the stage 4 graph crosses a job card other than its own ends', async ({ page }) => {
  await page.goto(PART_5);
  const crossings = await graph(page, 0).evaluate((figure) => {
    // Cards in the SVG's user space: the rect's box moved by its group's translate.
    const cards = Array.from(figure.querySelectorAll<SVGGElement>('.wfg-job')).map((g) => {
      const box = g.querySelector('rect')!.getBBox();
      const m = g.transform.baseVal.consolidate()!.matrix;
      const name = g.querySelector('.wfg-name')?.textContent ?? '';
      return { name, x: box.x + m.e, y: box.y + m.f, w: box.width, h: box.height };
    });
    // A point on a card's border (within 1px) is where an edge starts or ends.
    const touches = (c: (typeof cards)[number], p: DOMPoint) =>
      p.x >= c.x - 1 && p.x <= c.x + c.w + 1 && p.y >= c.y - 1 && p.y <= c.y + c.h + 1;
    const inside = (c: (typeof cards)[number], p: DOMPoint) =>
      p.x > c.x + 1 && p.x < c.x + c.w - 1 && p.y > c.y + 1 && p.y < c.y + c.h - 1;

    const found: string[] = [];
    for (const path of figure.querySelectorAll<SVGPathElement>('.wfg-edges path')) {
      const length = path.getTotalLength();
      const start = path.getPointAtLength(0);
      const end = path.getPointAtLength(length);
      const others = cards.filter((c) => !touches(c, start) && !touches(c, end));
      const ends = cards.filter((c) => touches(c, start) || touches(c, end));
      if (ends.length !== 2) found.push(`${path.getAttribute('d')} touches ${ends.length} cards at its ends`);
      for (let at = 0; at <= length; at += 2) {
        const p = path.getPointAtLength(at);
        const hit = others.find((c) => inside(c, p));
        if (hit) {
          found.push(`${ends.map((c) => c.name).join(' -> ')} crosses "${hit.name}" at ${p.x.toFixed(0)},${p.y.toFixed(0)}`);
          break;
        }
      }
    }
    return found;
  });
  expect(crossings, crossings.join('\n')).toEqual([]);
});

test.describe('at 360px', () => {
  test.use({ viewport: { width: 360, height: 780 } });

  for (const { name, index } of GRAPHS) {
    test(`the ${name} graph scrolls sideways inside its container, by keyboard too`, async ({ page }) => {
      await page.goto(PART_5);
      const scroller = graph(page, index).getByRole('region');
      await scroller.scrollIntoViewIfNeeded();
      const { scrollWidth, clientWidth } = await scroller.evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      }));
      expect(scrollWidth, `${name} graph does not need to scroll`).toBeGreaterThan(clientWidth);

      await scroller.focus();
      await expect(scroller).toBeFocused();
      await page.keyboard.press('ArrowRight');
      await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);

      const pageOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(pageOverflow, `the page scrolls sideways by ${pageOverflow}px`).toBeLessThanOrEqual(0);
    });
  }

  test('the scroll regions are reached with Tab', async ({ page }) => {
    await page.goto(PART_5);
    const reached = new Set<number>();
    for (let i = 0; i < 200 && reached.size < 2; i++) {
      await page.keyboard.press('Tab');
      const index = await page.evaluate(() => {
        const scrollers = Array.from(document.querySelectorAll('figure.wfg .wfg-scroll'));
        return scrollers.indexOf(document.activeElement as Element);
      });
      if (index >= 0) reached.add(index);
    }
    expect([...reached].sort()).toEqual([0, 1]);
  });
});
