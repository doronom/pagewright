import { test, expect } from '@playwright/test';
import { sitemapPaths } from './helpers';

// Production build only (the "site" project).
test('production build contains no draft pages', async ({ request }) => {
  const articleRoutes = sitemapPaths('dist').filter((r) => r.startsWith('articles/'));
  expect(articleRoutes.filter((r) => !r.startsWith('articles/page/'))).toEqual([
    'articles/',
    'articles/api-layer-and-test-data/',
    'articles/authentication-and-fixtures/',
    'articles/automation-in-shared-environments/',
    'articles/ci-cd-and-observability/',
    'articles/dynamicpage-and-actions/',
    'articles/from-company-framework-to-template/',
    'articles/second-app-one-change-to-core/',
    'articles/why-config-driven/',
  ]);
  // Every part of the series and both standalone articles are published now, so no article page may carry the Draft badge.
  for (const route of articleRoutes.filter((r) => r !== 'articles/')) {
    const html = await (await request.get(route)).text();
    expect(html, `${route} shows the Draft badge`).not.toContain('data-test="draft-badge"');
  }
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
});

test('series part 6 is published, in the feed, and follows part 5', async ({ page, request }) => {
  const PART_6 = 'articles/from-company-framework-to-template/';
  expect((await request.get(PART_6)).status()).toBe(200);
  expect(sitemapPaths('dist')).toContain(PART_6);
  const rss = await (await request.get('rss.xml')).text();
  expect(rss).toContain(PART_6);

  await page.goto('series/config-driven-framework/');
  await expect(page.locator('[data-test="series-part-row"][data-test-part="6"]')).toHaveAttribute(
    'data-test-status',
    'published',
  );

  await page.goto('articles/ci-cd-and-observability/');
  await page.getByTestId('series-nav-next').click();
  await expect(page).toHaveURL(/\/articles\/from-company-framework-to-template\/$/);
  await expect(page.getByTestId('page-title')).toHaveText('From a company framework to a reusable template');
  await expect(page.getByTestId('series-badge')).toHaveText(/Part 6 of 6/);
  await expect(page.getByTestId('draft-badge')).toHaveCount(0);
  await expect(page.getByTestId('series-nav-prev')).toHaveAttribute('href', /\/articles\/ci-cd-and-observability\/$/);
  // Part 6 is the last part, so there is no next part.
  await expect(page.getByTestId('series-nav-next')).toHaveCount(0);
});

test('the second-client article is published standalone, outside the series', async ({ page, request }) => {
  const ARTICLE = 'articles/second-app-one-change-to-core/';
  expect((await request.get(ARTICLE)).status()).toBe(200);
  expect(sitemapPaths('dist')).toContain(ARTICLE);
  const rss = await (await request.get('rss.xml')).text();
  expect(rss).toContain(ARTICLE);

  await page.goto('articles/');
  const card = page.locator('[data-test="article-card"][data-test-id="second-app-one-change-to-core"]');
  await expect(card).toHaveCount(1);
  await expect(card.getByTestId('article-card-link')).toHaveText('A second application, and one change to core');
  await expect(card.locator('time')).toHaveAttribute('datetime', /^2026-12-21/);
  await expect(card.getByTestId('draft-badge')).toHaveCount(0);

  await page.goto(ARTICLE);
  await expect(page.getByTestId('page-title')).toHaveText('A second application, and one change to core');
  await expect(page.getByTestId('draft-badge')).toHaveCount(0);
  // Standalone: no series badge or series navigation on the article.
  await expect(page.getByTestId('series-badge')).toHaveCount(0);
  await expect(page.getByTestId('series-nav')).toHaveCount(0);

  // The series still has its six parts, none of them this article, and part 6 still ends it.
  await page.goto('series/config-driven-framework/');
  await expect(page.getByTestId('series-part-row')).toHaveCount(6);
  await expect(page.locator(`a[href$="/${ARTICLE}"]`)).toHaveCount(0);
  await page.goto('articles/from-company-framework-to-template/');
  await expect(page.getByTestId('series-nav-next')).toHaveCount(0);
});

test('the shared-environments article is published standalone, outside the series', async ({ page, request }) => {
  const ARTICLE = 'articles/automation-in-shared-environments/';
  const TITLE = /^Automation in a shared environment, full of other people['’]s data$/;
  expect((await request.get(ARTICLE)).status()).toBe(200);
  expect(sitemapPaths('dist')).toContain(ARTICLE);
  const rss = await (await request.get('rss.xml')).text();
  expect(rss).toContain(ARTICLE);

  await page.goto('articles/');
  const card = page.locator('[data-test="article-card"][data-test-id="automation-in-shared-environments"]');
  await expect(card).toHaveCount(1);
  await expect(card.getByTestId('article-card-link')).toHaveText(TITLE);
  await expect(card.locator('time')).toHaveAttribute('datetime', /^2026-12-27/);
  await expect(card.getByTestId('draft-badge')).toHaveCount(0);

  await page.goto(ARTICLE);
  await expect(page.getByTestId('page-title')).toHaveText(TITLE);
  await expect(page.getByTestId('draft-badge')).toHaveCount(0);
  // Standalone: no series badge or series navigation on the article.
  await expect(page.getByTestId('series-badge')).toHaveCount(0);
  await expect(page.getByTestId('series-nav')).toHaveCount(0);

  await page.goto('series/config-driven-framework/');
  await expect(page.locator(`a[href$="/${ARTICLE}"]`)).toHaveCount(0);
});
