import { test, expect } from '@playwright/test';
import { sitemapPaths } from './helpers';

// Production build only (the "site" project).
test('production build contains no draft pages', async ({ request }) => {
  const articleRoutes = sitemapPaths('dist').filter((r) => r.startsWith('articles/'));
  expect(articleRoutes.filter((r) => !r.startsWith('articles/page/'))).toEqual([
    'articles/',
    'articles/api-layer-and-test-data/',
    'articles/authentication-and-fixtures/',
    'articles/ci-cd-and-observability/',
    'articles/dynamicpage-and-actions/',
    'articles/why-config-driven/',
  ]);
  expect((await request.get('articles/placeholder-article/')).status()).toBe(404);
  const rss = await (await request.get('rss.xml')).text();
  expect(rss).not.toContain('placeholder-article');
});

test('test numbers render only together (badge, telemetry, footer line)', async ({ page }) => {
  await page.goto('');
  const counts = await Promise.all(
    ['test-status-link', 'suite-telemetry', 'footer-test-line'].map((id) => page.getByTestId(id).count()),
  );
  expect(counts).toEqual(counts[0] ? [1, 1, 1] : [0, 0, 0]);
  if (counts[0]) {
    await expect(page.getByTestId('telemetry-passed')).toHaveText(/^\s*\d+ passed\s*$/);
  }
});

test('series parts 1 and 2 are published and linked in order', async ({ page }) => {
  await page.goto('series/config-driven-framework/');
  for (const part of ['1', '2']) {
    await expect(page.locator(`[data-test="series-part-row"][data-test-part="${part}"]`)).toHaveAttribute(
      'data-test-status',
      'published',
    );
  }
  await page.goto('articles/why-config-driven/');
  await page.getByTestId('series-nav-next').click();
  await expect(page).toHaveURL(/\/articles\/dynamicpage-and-actions\/$/);
  await expect(page.getByTestId('page-title')).toHaveText('DynamicPage and the actions layer');
  await expect(page.getByTestId('series-nav-prev')).toHaveAttribute('href', /\/articles\/why-config-driven\/$/);
});

test('series part 3 is published, in the feed, and follows part 2', async ({ page, request }) => {
  const PART_3 = 'articles/authentication-and-fixtures/';
  expect((await request.get(PART_3)).status()).toBe(200);
  expect(sitemapPaths('dist')).toContain(PART_3);
  const rss = await (await request.get('rss.xml')).text();
  expect(rss).toContain(PART_3);

  await page.goto('series/config-driven-framework/');
  await expect(page.locator('[data-test="series-part-row"][data-test-part="3"]')).toHaveAttribute(
    'data-test-status',
    'published',
  );

  await page.goto('articles/dynamicpage-and-actions/');
  await page.getByTestId('series-nav-next').click();
  await expect(page).toHaveURL(/\/articles\/authentication-and-fixtures\/$/);
  await expect(page.getByTestId('page-title')).toHaveText('Authentication and fixtures');
  await expect(page.getByTestId('series-nav-prev')).toHaveAttribute('href', /\/articles\/dynamicpage-and-actions\/$/);
});

test('series part 4 is published, in the feed, and follows part 3', async ({ page, request }) => {
  const PART_4 = 'articles/api-layer-and-test-data/';
  expect((await request.get(PART_4)).status()).toBe(200);
  expect(sitemapPaths('dist')).toContain(PART_4);
  const rss = await (await request.get('rss.xml')).text();
  expect(rss).toContain(PART_4);

  await page.goto('series/config-driven-framework/');
  await expect(page.locator('[data-test="series-part-row"][data-test-part="4"]')).toHaveAttribute(
    'data-test-status',
    'published',
  );

  await page.goto('articles/authentication-and-fixtures/');
  await page.getByTestId('series-nav-next').click();
  await expect(page).toHaveURL(/\/articles\/api-layer-and-test-data\/$/);
  await expect(page.getByTestId('page-title')).toHaveText('The API layer and test data');
  await expect(page.getByTestId('series-nav-prev')).toHaveAttribute('href', /\/articles\/authentication-and-fixtures\/$/);
});

test('series part 5 is published, in the feed, and follows part 4', async ({ page, request }) => {
  const PART_5 = 'articles/ci-cd-and-observability/';
  expect((await request.get(PART_5)).status()).toBe(200);
  expect(sitemapPaths('dist')).toContain(PART_5);
  const rss = await (await request.get('rss.xml')).text();
  expect(rss).toContain(PART_5);

  await page.goto('series/config-driven-framework/');
  await expect(page.locator('[data-test="series-part-row"][data-test-part="5"]')).toHaveAttribute(
    'data-test-status',
    'published',
  );

  await page.goto('articles/api-layer-and-test-data/');
  await page.getByTestId('series-nav-next').click();
  await expect(page).toHaveURL(/\/articles\/ci-cd-and-observability\/$/);
  await expect(page.getByTestId('page-title')).toHaveText('CI/CD and observability');
  await expect(page.getByTestId('series-badge')).toHaveText(/Part 5 of 6/);
  await expect(page.getByTestId('draft-badge')).toHaveCount(0);
  await expect(page.getByTestId('series-nav-prev')).toHaveAttribute('href', /\/articles\/api-layer-and-test-data\/$/);
  // Part 6 is still a draft, so the next part is "coming soon", not a link.
  const next = page.getByTestId('series-nav-next');
  await expect(next).toHaveAttribute('data-test-status', 'coming-soon');
  await expect(next.locator('a')).toHaveCount(0);
  expect(await next.evaluate((el) => el.tagName)).not.toBe('A');
});
