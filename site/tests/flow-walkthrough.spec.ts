import { test, expect, type Page } from '@playwright/test';

// Runs against the drafts-included build (dist-drafts), like the other article component tests.
const ARTICLE = 'articles/why-config-driven/';
const PLAY_INTERVAL_MS = 2800;
const UI_STEPS = 10;

function panel(page: Page, id: 'ui' | 'api' | 'auth') {
  return page.locator(`[data-test="flow-panel"][data-flow-panel="${id}"]`);
}

function tab(page: Page, id: 'ui' | 'api' | 'auth') {
  return page.locator(`[data-test="flow-tab"][data-flow-tab="${id}"]`);
}

test.describe('flow walkthrough', () => {
  test('starts on step 1 and Next moves to step 2', async ({ page }) => {
    await page.goto(ARTICLE);
    const ui = panel(page, 'ui');
    const steps = ui.getByTestId('flow-step');
    await expect(steps).toHaveCount(UI_STEPS);
    await expect(steps.nth(0)).toBeVisible();
    for (let i = 1; i < UI_STEPS; i++) await expect(steps.nth(i)).toBeHidden();
    await expect(ui.getByTestId('flow-prev')).toBeDisabled();
    await expect(ui.locator('[data-test="flow-node"][data-node="spec"]')).toHaveClass(/\bis-current\b/);

    await ui.getByTestId('flow-next').click();
    await expect(steps.nth(1)).toBeVisible();
    await expect(steps.nth(0)).toBeHidden();
    await expect(ui.getByTestId('flow-prev')).toBeEnabled();
    await expect(ui.locator('[data-test="flow-node"][data-node="clientFx"]')).toHaveClass(/\bis-current\b/);
    await expect(ui.locator('[data-test="flow-node"][data-node="spec"]')).toHaveClass(/\bis-visited\b/);
    await expect(ui.locator('[data-test="flow-node"][data-node="spec"]')).not.toHaveClass(/\bis-current\b/);
  });

  test('a step dot jumps to the last step, which shows success', async ({ page }) => {
    await page.goto(ARTICLE);
    const ui = panel(page, 'ui');
    await ui.getByTestId('flow-step-dot').last().click();
    const last = ui.getByTestId('flow-step').last();
    await expect(last).toBeVisible();
    await expect(last).toHaveAttribute('data-status', 'success');
    await expect(ui.locator('[data-test="flow-node"][data-node="browser"]')).toHaveClass(/\bis-success\b/);
    await expect(ui.getByTestId('flow-step-dot').last()).toHaveAttribute('aria-current', 'step');
    await expect(ui.getByTestId('flow-next')).toBeDisabled();
  });

  test('Play advances on its own and Pause stops it', async ({ page }) => {
    await page.clock.install();
    await page.goto(ARTICLE);
    const ui = panel(page, 'ui');
    const steps = ui.getByTestId('flow-step');
    const play = ui.getByTestId('flow-play');

    await play.click();
    await expect(play).toHaveText('Pause');
    await expect(play).toHaveAttribute('aria-pressed', 'true');
    await page.clock.runFor(PLAY_INTERVAL_MS);
    await expect(steps.nth(1)).toBeVisible();

    await play.click();
    await expect(play).toHaveText('Play');
    await expect(play).toHaveAttribute('aria-pressed', 'false');
    await page.clock.runFor(PLAY_INTERVAL_MS * 3);
    await expect(steps.nth(1)).toBeVisible();
    await expect(steps.nth(2)).toBeHidden();
  });

  test('ArrowRight inside a panel advances a step', async ({ page }) => {
    await page.goto(ARTICLE);
    const ui = panel(page, 'ui');
    await ui.getByTestId('flow-diagram-scroll').focus();
    await page.keyboard.press('ArrowRight');
    await expect(ui.getByTestId('flow-step').nth(1)).toBeVisible();
    await expect(ui.getByTestId('flow-step').nth(0)).toBeHidden();
  });

  test('tabs switch panels, and ArrowRight moves to the next tab', async ({ page }) => {
    await page.goto(ARTICLE);
    await tab(page, 'api').click();
    await expect(tab(page, 'api')).toHaveAttribute('aria-selected', 'true');
    await expect(panel(page, 'api')).toBeVisible();
    await expect(panel(page, 'ui')).toBeHidden();
    await expect(panel(page, 'api').getByTestId('flow-step').first()).toBeVisible();

    await tab(page, 'api').focus();
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, 'auth')).toBeFocused();
    await expect(tab(page, 'auth')).toHaveAttribute('aria-selected', 'true');
    await expect(tab(page, 'api')).toHaveAttribute('aria-selected', 'false');
    await expect(panel(page, 'auth')).toBeVisible();
    await expect(panel(page, 'api')).toBeHidden();
  });
});

test.describe('flow walkthrough at 360px', () => {
  test.use({ viewport: { width: 360, height: 780 } });

  test('the page does not scroll sideways and the diagram follows the dot', async ({ page }) => {
    await page.goto(ARTICLE);
    const pageScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(pageScroll).toBe(false);

    const ui = panel(page, 'ui');
    const scroller = ui.getByTestId('flow-diagram-scroll');
    expect(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    expect(await scroller.evaluate((el) => el.scrollLeft)).toBe(0);

    // Step 3 is core/fixtures.ts, the right-hand node of the top row.
    await ui.getByTestId('flow-step-dot').nth(2).click();
    await expect(ui.locator('[data-test="flow-node"][data-node="coreFx"]')).toHaveClass(/\bis-current\b/);
    await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  });
});

test.describe('flow walkthrough without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('every UI step is visible and the controls are hidden', async ({ page }) => {
    await page.goto(ARTICLE);
    const ui = panel(page, 'ui');
    const steps = ui.getByTestId('flow-step');
    await expect(steps).toHaveCount(UI_STEPS);
    for (let i = 0; i < UI_STEPS; i++) await expect(steps.nth(i)).toBeVisible();
    await expect(ui.getByTestId('flow-controls')).toBeHidden();
    await expect(page.getByTestId('flow-controls')).toHaveCount(3);
    for (const controls of await page.getByTestId('flow-controls').all()) await expect(controls).toBeHidden();
  });
});

// Series part 2 has two walkthroughs on one page. Each keeps its own tab and step, and the
// "goto: missing value" tab ends in a failure at step 3.
test.describe('two flow walkthroughs on one page', () => {
  const PART_2 = 'articles/dynamicpage-and-actions/';

  function walkthrough(page: Page, id: 'dynamicpage-flows' | 'autocomplete-flows') {
    return page.locator(`[data-test="flow-walkthrough"][data-test-id="${id}"]`);
  }

  function panelIn(root: ReturnType<typeof walkthrough>, id: string) {
    return root.locator(`[data-test="flow-panel"][data-flow-panel="${id}"]`);
  }

  function tabIn(root: ReturnType<typeof walkthrough>, id: string) {
    return root.locator(`[data-test="flow-tab"][data-flow-tab="${id}"]`);
  }

  test('both render, each with its own tabs', async ({ page }) => {
    await page.goto(PART_2);
    await expect(page.getByTestId('flow-walkthrough')).toHaveCount(2);
    await expect(walkthrough(page, 'dynamicpage-flows').getByTestId('flow-tab')).toHaveText([
      'goto',
      'goto: missing value',
      'executeSection',
    ]);
    await expect(walkthrough(page, 'autocomplete-flows').getByTestId('flow-tab')).toHaveText([
      'Before the fix',
      'After the fix',
    ]);
  });

  test('stepping one walkthrough leaves the other where it was', async ({ page }) => {
    await page.goto(PART_2);
    const first = walkthrough(page, 'dynamicpage-flows');
    const second = walkthrough(page, 'autocomplete-flows');
    const goto = panelIn(first, 'goto');
    const before = panelIn(second, 'before');

    await goto.getByTestId('flow-next').click();
    await goto.getByTestId('flow-next').click();
    await expect(goto.getByTestId('flow-step').nth(2)).toBeVisible();
    await expect(before.getByTestId('flow-step').nth(0)).toBeVisible();
    await expect(before.getByTestId('flow-prev')).toBeDisabled();

    await before.getByTestId('flow-next').click();
    await expect(before.getByTestId('flow-step').nth(1)).toBeVisible();
    await expect(goto.getByTestId('flow-step').nth(2)).toBeVisible();

    await tabIn(second, 'after').click();
    await expect(panelIn(second, 'after')).toBeVisible();
    await expect(before).toBeHidden();
    await expect(tabIn(first, 'goto')).toHaveAttribute('aria-selected', 'true');
    await expect(goto).toBeVisible();
  });

  test('the "goto: missing value" tab ends in a failure at step 3', async ({ page }) => {
    await page.goto(PART_2);
    const first = walkthrough(page, 'dynamicpage-flows');
    await tabIn(first, 'goto-missing').click();
    const missing = panelIn(first, 'goto-missing');
    await expect(missing).toBeVisible();
    await expect(missing.getByTestId('flow-step')).toHaveCount(3);

    await missing.getByTestId('flow-step-dot').nth(2).click();
    const step3 = missing.getByTestId('flow-step').nth(2);
    await expect(step3).toBeVisible();
    await expect(step3).toHaveAttribute('data-status', 'failure');
    await expect(missing.locator('[data-test="flow-node"][data-node="shared"]')).toHaveClass(/\bis-failure\b/);
    await expect(missing.getByTestId('flow-next')).toBeDisabled();
    // The other walkthrough is untouched.
    const before = panelIn(walkthrough(page, 'autocomplete-flows'), 'before');
    await expect(before.getByTestId('flow-step').nth(0)).toBeVisible();
  });
});

// Series part 3 has two walkthroughs: token expiry (4 tabs) and two applications in one test (1 tab).
// Two of the token tabs end in a failure, the other three tabs end in success.
test.describe('series part 3 walkthroughs', () => {
  const PART_3 = 'articles/authentication-and-fixtures/';
  const TABS = [
    { walkthrough: 'token-expiry-flows', tab: 'problem', steps: 6, node: 'server', status: 'failure' },
    { walkthrough: 'token-expiry-flows', tab: 'api', steps: 7, node: 'server', status: 'success' },
    { walkthrough: 'token-expiry-flows', tab: 'api-fails', steps: 5, node: 'server', status: 'failure' },
    { walkthrough: 'token-expiry-flows', tab: 'browser', steps: 8, node: 'test', status: 'success' },
    { walkthrough: 'multi-app-flows', tab: 'approval', steps: 9, node: 'cust', status: 'success' },
  ] as const;

  function walkthrough(page: Page, id: string) {
    return page.locator(`[data-test="flow-walkthrough"][data-test-id="${id}"]`);
  }

  test('both walkthroughs enhance', async ({ page }) => {
    await page.goto(PART_3);
    await expect(page.getByTestId('flow-walkthrough')).toHaveCount(2);
    for (const id of ['token-expiry-flows', 'multi-app-flows']) {
      const root = walkthrough(page, id);
      await expect(root.getByTestId('flow-controls').first()).toBeVisible();
      await expect(root.getByTestId('flow-step').first()).toBeVisible();
      await expect(root.getByTestId('flow-step').nth(1)).toBeHidden();
    }
    await expect(walkthrough(page, 'token-expiry-flows').getByTestId('flow-tab')).toHaveText([
      'The problem',
      'API call with refresh',
      "Refresh doesn't help",
      'Browser session',
    ]);
  });

  for (const { walkthrough: id, tab, steps, node, status } of TABS) {
    test(`"${tab}" reaches its last step, which shows ${status}`, async ({ page }) => {
      await page.goto(PART_3);
      const root = walkthrough(page, id);
      const tabButton = root.locator(`[data-test="flow-tab"][data-flow-tab="${tab}"]`);
      if (await tabButton.count()) await tabButton.click();
      const panel = root.locator(`[data-test="flow-panel"][data-flow-panel="${tab}"]`);
      await expect(panel).toBeVisible();
      await expect(panel.getByTestId('flow-step')).toHaveCount(steps);

      await panel.getByTestId('flow-step-dot').last().click();
      const last = panel.getByTestId('flow-step').last();
      await expect(last).toBeVisible();
      await expect(last).toHaveAttribute('data-status', status);
      await expect(panel.locator(`[data-test="flow-node"][data-node="${node}"]`)).toHaveClass(
        new RegExp(`\\bis-${status}\\b`),
      );
      await expect(panel.getByTestId('flow-next')).toBeDisabled();
    });
  }

  test.describe('at 360px', () => {
    test.use({ viewport: { width: 360, height: 780 } });

    test('nothing overflows on any tab', async ({ page }) => {
      await page.goto(PART_3);
      const overflows = () =>
        page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      expect(await overflows()).toBe(false);
      for (const { walkthrough: id, tab } of TABS) {
        const root = walkthrough(page, id);
        const tabButton = root.locator(`[data-test="flow-tab"][data-flow-tab="${tab}"]`);
        if (await tabButton.count()) await tabButton.click();
        const panel = root.locator(`[data-test="flow-panel"][data-flow-panel="${tab}"]`);
        await panel.getByTestId('flow-step-dot').last().click();
        await expect(panel.getByTestId('flow-step').last()).toBeVisible();
        expect(await overflows(), `${id}/${tab} makes the page scroll sideways`).toBe(false);
        // Each panel fits its own width; only the diagram may scroll inside its scroller.
        const panelOverflow = await panel.evaluate((el) => el.scrollWidth - el.clientWidth);
        expect(panelOverflow, `${id}/${tab} panel overflows by ${panelOverflow}px`).toBeLessThanOrEqual(0);
      }
    });
  });
});

// Series part 4 has one walkthrough with 3 tabs. "4xx: fails at once" ends in a failure, the other two in success.
test.describe('series part 4 walkthrough', () => {
  const PART_4 = 'articles/api-layer-and-test-data/';
  const TABS = [
    { tab: 'retry', steps: 8, node: 'result', status: 'success' },
    { tab: 'fail', steps: 6, node: 'result', status: 'failure' },
    { tab: 'expect', steps: 5, node: 'test', status: 'success' },
  ] as const;

  function walkthrough(page: Page) {
    return page.locator('[data-test="flow-walkthrough"][data-test-id="api-client-flows"]');
  }

  test('the walkthrough enhances', async ({ page }) => {
    await page.goto(PART_4);
    await expect(page.getByTestId('flow-walkthrough')).toHaveCount(1);
    const root = walkthrough(page);
    await expect(root.getByTestId('flow-controls').first()).toBeVisible();
    await expect(root.getByTestId('flow-step').first()).toBeVisible();
    await expect(root.getByTestId('flow-step').nth(1)).toBeHidden();
    await expect(root.getByTestId('flow-tab')).toHaveText([
      '5xx: retried',
      '4xx: fails at once',
      'expectError',
    ]);
  });

  for (const { tab, steps, node, status } of TABS) {
    test(`"${tab}" reaches its last step, which shows ${status}`, async ({ page }) => {
      await page.goto(PART_4);
      const root = walkthrough(page);
      await root.locator(`[data-test="flow-tab"][data-flow-tab="${tab}"]`).click();
      const panel = root.locator(`[data-test="flow-panel"][data-flow-panel="${tab}"]`);
      await expect(panel).toBeVisible();
      await expect(panel.getByTestId('flow-step')).toHaveCount(steps);

      await panel.getByTestId('flow-step-dot').last().click();
      const last = panel.getByTestId('flow-step').last();
      await expect(last).toBeVisible();
      await expect(last).toHaveAttribute('data-status', status);
      await expect(panel.locator(`[data-test="flow-node"][data-node="${node}"]`)).toHaveClass(
        new RegExp(`\\bis-${status}\\b`),
      );
      await expect(panel.getByTestId('flow-next')).toBeDisabled();
    });
  }

  test.describe('at 360px', () => {
    test.use({ viewport: { width: 360, height: 780 } });

    test('nothing overflows on any tab', async ({ page }) => {
      await page.goto(PART_4);
      const overflows = () =>
        page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      expect(await overflows()).toBe(false);
      for (const { tab } of TABS) {
        const root = walkthrough(page);
        await root.locator(`[data-test="flow-tab"][data-flow-tab="${tab}"]`).click();
        const panel = root.locator(`[data-test="flow-panel"][data-flow-panel="${tab}"]`);
        await panel.getByTestId('flow-step-dot').last().click();
        await expect(panel.getByTestId('flow-step').last()).toBeVisible();
        expect(await overflows(), `${tab} makes the page scroll sideways`).toBe(false);
        const panelOverflow = await panel.evaluate((el) => el.scrollWidth - el.clientWidth);
        expect(panelOverflow, `${tab} panel overflows by ${panelOverflow}px`).toBeLessThanOrEqual(0);
      }
    });
  });
});

// Series part 5 has one walkthrough with 3 tabs. Only "All parallel" ends in success; the other two end on a plain
// current node. Some of its steps light several nodes at once with `also`, for jobs that run together.
test.describe('series part 5 walkthrough', () => {
  const PART_5 = 'articles/ci-cd-and-observability/';
  const TABS = [
    { tab: 'one', steps: 5, node: 'end', status: undefined },
    { tab: 'columns', steps: 7, node: 'report', status: undefined },
    { tab: 'parallel', steps: 7, node: 'report', status: 'success' },
  ] as const;

  function walkthrough(page: Page) {
    return page.locator('[data-test="flow-walkthrough"][data-test-id="ci-job-flows"]');
  }

  async function openTab(page: Page, tab: string) {
    const root = walkthrough(page);
    await root.locator(`[data-test="flow-tab"][data-flow-tab="${tab}"]`).click();
    const panel = root.locator(`[data-test="flow-panel"][data-flow-panel="${tab}"]`);
    await expect(panel).toBeVisible();
    return panel;
  }

  /** Goes to step `n` (1-based) and returns the ids of the nodes marked current, in document order. */
  async function currentNodes(page: Page, tab: string, n: number): Promise<string[]> {
    const panel = await openTab(page, tab);
    await panel.getByTestId('flow-step-dot').nth(n - 1).click();
    await expect(panel.getByTestId('flow-step').nth(n - 1)).toBeVisible();
    return panel
      .locator('[data-test="flow-node"].is-current')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-node') ?? ''));
  }

  test('the walkthrough enhances', async ({ page }) => {
    await page.goto(PART_5);
    await expect(page.getByTestId('flow-walkthrough')).toHaveCount(1);
    const root = walkthrough(page);
    await expect(root.getByTestId('flow-controls').first()).toBeVisible();
    await expect(root.getByTestId('flow-step').first()).toBeVisible();
    await expect(root.getByTestId('flow-step').nth(1)).toBeHidden();
    await expect(root.getByTestId('flow-tab')).toHaveText(['One job', 'Two columns', 'All parallel']);
  });

  for (const { tab, steps, node, status } of TABS) {
    test(`"${tab}" reaches its last step${status ? `, which shows ${status}` : ''}`, async ({ page }) => {
      await page.goto(PART_5);
      const panel = await openTab(page, tab);
      await expect(panel.getByTestId('flow-step')).toHaveCount(steps);

      await panel.getByTestId('flow-step-dot').last().click();
      const last = panel.getByTestId('flow-step').last();
      await expect(last).toBeVisible();
      const target = panel.locator(`[data-test="flow-node"][data-node="${node}"]`);
      if (status) {
        await expect(last).toHaveAttribute('data-status', status);
        await expect(target).toHaveClass(new RegExp(`\\bis-${status}\\b`));
      } else {
        await expect(last).not.toHaveAttribute('data-status');
        await expect(target).toHaveClass(/\bis-current\b/);
      }
      await expect(panel.getByTestId('flow-next')).toBeDisabled();
    });
  }

  test('"Two columns" lights a whole column at once', async ({ page }) => {
    await page.goto(PART_5);
    expect(await currentNodes(page, 'columns', 2)).toEqual(['a1', 'a2', 'a3', 'a4']);
    expect(await currentNodes(page, 'columns', 3)).toEqual(['b1', 'b2', 'b3', 'b4']);
    // The first column was active in step 2, so it counts as visited in step 3.
    const panel = walkthrough(page).locator('[data-test="flow-panel"][data-flow-panel="columns"]');
    for (const id of ['a1', 'a2', 'a3', 'a4']) {
      await expect(panel.locator(`[data-test="flow-node"][data-node="${id}"]`)).toHaveClass(/\bis-visited\b/);
    }
  });

  test('"All parallel" step 3 lights the navigation, api and ui/e2e jobs together', async ({ page }) => {
    await page.goto(PART_5);
    expect(await currentNodes(page, 'parallel', 3)).toEqual(['g1', 'g2', 'g3']);
  });

  test.describe('at 360px', () => {
    test.use({ viewport: { width: 360, height: 780 } });

    test('"All parallel" step 3 centers the middle of its three job nodes', async ({ page }) => {
      await page.goto(PART_5);
      expect(await currentNodes(page, 'parallel', 3)).toEqual(['g1', 'g2', 'g3']);
      const scroller = walkthrough(page).locator('[data-flow-panel="parallel"] .flow-svg-scroll');
      const expected = await scroller.evaluate((el) => {
        const svg = el.querySelector<SVGSVGElement>('.flow-svg')!;
        const xs = ['g1', 'g2', 'g3'].map((id) =>
          Number(el.querySelector<SVGGElement>(`[data-node="${id}"]`)!.dataset.x),
        );
        const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
        const middle = ((Math.min(...xs) + Math.max(...xs)) / 2) * scale;
        const max = el.scrollWidth - el.clientWidth;
        return { left: Math.min(max, Math.max(0, middle - el.clientWidth / 2)), scrolls: max > 0 };
      });
      expect(expected.scrolls, 'the diagram should scroll at 360px').toBe(true);
      await expect
        .poll(() => scroller.evaluate((el) => el.scrollLeft))
        .toBeGreaterThanOrEqual(expected.left - 3);
      expect(await scroller.evaluate((el) => el.scrollLeft)).toBeLessThanOrEqual(expected.left + 3);
    });

    test('nothing overflows on any tab', async ({ page }) => {
      await page.goto(PART_5);
      const overflows = () =>
        page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      expect(await overflows()).toBe(false);
      for (const { tab } of TABS) {
        const panel = await openTab(page, tab);
        await panel.getByTestId('flow-step-dot').last().click();
        await expect(panel.getByTestId('flow-step').last()).toBeVisible();
        expect(await overflows(), `${tab} makes the page scroll sideways`).toBe(false);
        const panelOverflow = await panel.evaluate((el) => el.scrollWidth - el.clientWidth);
        expect(panelOverflow, `${tab} panel overflows by ${panelOverflow}px`).toBeLessThanOrEqual(0);
      }
    });
  });
});
