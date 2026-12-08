import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

// Runs against the drafts-included build (dist-drafts), which is never deployed.
// The layout is checked on series part 6, the last part. The components it doesn't use
// (RepoCode, a titled code block, callouts, Diagram) are checked on the earlier articles that use them.
const ARTICLE = 'articles/from-company-framework-to-template/';
const PART_1 = 'articles/why-config-driven/';
const PART_3 = 'articles/authentication-and-fixtures/';

test.describe('article layout', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(ARTICLE);
  });

  test('header shows series badge, meta and tags', async ({ page }) => {
    await expect(page.getByTestId('page-title')).toHaveText('From a company framework to a reusable template');
    await expect(page.getByTestId('series-badge')).toHaveText(/Part 6 of 6/);
    await expect(page.getByTestId('article-date')).toBeVisible();
    await expect(page.getByTestId('reading-time')).toHaveText(/^\d+ min read$/);
    await expect(page.getByTestId('article-tags').getByTestId('tag-chip')).toHaveCount(4);
  });

  test('renders the patterns table with its part links', async ({ page }) => {
    const table = page.getByTestId('table');
    await expect(table).toHaveCount(1);
    await expect(table.locator('tbody tr')).toHaveCount(6);
    // The Part column links each number to its article (relative links, resolved here).
    const parts = await table
      .locator('tbody tr td:last-child')
      .evaluateAll((cells) =>
        cells.map((cell) => Array.from(cell.querySelectorAll('a')).map((a) => new URL(a.href).pathname.split('/').at(-2))),
      );
    expect(parts).toEqual([
      ['authentication-and-fixtures'],
      ['dynamicpage-and-actions'],
      ['why-config-driven', 'dynamicpage-and-actions'],
      ['authentication-and-fixtures'],
      ['api-layer-and-test-data'],
      ['api-layer-and-test-data'],
    ]);
  });

  test('table of contents lists the headings and highlights the current one', async ({ page }) => {
    const headings = page.getByTestId('article-body').locator('h2, h3');
    const links = page.getByTestId('toc-link');
    await expect(links).toHaveCount(await headings.count());
    await expect(links.first()).toHaveAttribute('aria-current', 'true');

    const last = links.last();
    await last.click();
    await expect(last).toHaveAttribute('aria-current', 'true');
    await expect(links.first()).toHaveAttribute('aria-current', 'false');
  });

  test('series navigation links to the series and to part 5, with no next part', async ({ page }) => {
    const nav = page.getByTestId('series-nav');
    // Part 6 is the last part, so there is no next part.
    await expect(nav.getByTestId('series-nav-next')).toHaveCount(0);
    await expect(nav.getByTestId('series-nav-prev')).toHaveAttribute('href', /\/articles\/ci-cd-and-observability\/$/);
    await nav.getByTestId('series-nav-index').click();
    await expect(page).toHaveURL(/\/series\/config-driven-framework\/$/);
    await expect(page.locator('[data-test="series-part-row"][data-test-part="2"]')).toHaveAttribute(
      'data-test-status',
      'published',
    );
  });

  test('share copies the article link', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByTestId('share-copy-link').click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
      /\/articles\/from-company-framework-to-template\/$/,
    );
  });
});

test('in the drafts build, part 5 links to part 6 as its next part', async ({ page }) => {
  await page.goto('articles/ci-cd-and-observability/');
  const next = page.getByTestId('series-nav-next');
  await expect(next).toHaveAttribute('href', /\/articles\/from-company-framework-to-template\/$/);
  await next.click();
  await expect(page).toHaveURL(/\/articles\/from-company-framework-to-template\/$/);
});

test.describe('article components', () => {
  test('RepoCode quotes the real file with line numbers and a repo link', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(PART_1);
    const repoCode = page.locator('[data-test="repo-code"][data-test-file="core/client/ClientDefinition.ts"]');
    await expect(repoCode.getByTestId('code-file')).toHaveText('core/client/ClientDefinition.ts:7-17');
    await expect(repoCode.getByTestId('view-in-repo')).toHaveAttribute(
      'href',
      /\/blob\/main\/core\/client\/ClientDefinition\.ts#L7-L17$/,
    );
    const lines = repoCode.locator('[data-line]');
    await expect(lines).toHaveCount(11);
    await expect(lines.first()).toHaveAttribute('data-line', '7');

    const expected = fs
      .readFileSync(path.resolve('..', 'core/client/ClientDefinition.ts'), 'utf8')
      .split('\n')
      .slice(6, 17)
      .join('\n');
    await repoCode.getByTestId('copy-code').click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
  });

  test('fenced code block with a title copies its code', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const title = 'playwright.config.ts (abridged)';
    // The expected text is the fenced block as written in the article.
    const source = fs.readFileSync(path.resolve('src/content/articles/authentication-and-fixtures.mdx'), 'utf8');
    const start = source.indexOf(`\`\`\`ts title="${title}"\n`);
    expect(start).toBeGreaterThan(-1);
    const body = source.slice(source.indexOf('\n', start) + 1);
    const expected = body.slice(0, body.indexOf('\n```'));

    await page.goto(PART_3);
    const block = page.locator(`[data-test="code-block"][data-test-file="${title}"]`);
    await expect(block.getByTestId('code-file')).toHaveText(title);
    await block.getByTestId('copy-code').click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
  });

  test('renders callouts and a diagram', async ({ page }) => {
    await page.goto(PART_1);
    for (const type of ['tip', 'warning']) {
      await expect(page.locator(`[data-test="callout"][data-test-type="${type}"]`)).toBeVisible();
    }
    await expect(
      page.locator('[data-test="diagram-frame"][data-test-caption="core-and-client-two-layers-one-connection-point"]'),
    ).toBeVisible();
  });
});

test.describe('article layout at 360px', () => {
  test.use({ viewport: { width: 360, height: 780 } });

  test('table of contents is collapsible', async ({ page }) => {
    await page.goto(ARTICLE);
    const toggle = page.getByTestId('toc-toggle');
    const firstLink = page.getByTestId('toc-link').first();
    await expect(firstLink).toBeHidden();
    await toggle.click();
    await expect(firstLink).toBeVisible();
  });

  test('a Diagram scrolls inside its frame while the page does not', async ({ page }) => {
    await page.goto(PART_1);
    const scroller = page.getByTestId('diagram-scroll').first();
    const overflows = await scroller.evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(overflows).toBe(true);
    const pageScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(pageScroll).toBe(false);
  });

  test('the patterns table fits or scrolls inside its frame, and the page does not overflow', async ({ page }) => {
    await page.goto(ARTICLE);
    const table = page.getByTestId('table');
    await table.scrollIntoViewIfNeeded();
    const pageOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(pageOverflow, `the page scrolls sideways by ${pageOverflow}px`).toBeLessThanOrEqual(0);
    const box = await table.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(360);
  });
});
