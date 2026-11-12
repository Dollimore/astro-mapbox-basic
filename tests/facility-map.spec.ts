import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const read = (name: string) =>
  JSON.parse(readFileSync(new URL(`../src/data/${name}`, import.meta.url), 'utf8'));

const num = (text: string | null) => Number((text ?? '').replace(/,/g, ''));

test.describe('capacity dock', () => {
  test('dock figures at 2026 equal the published roll-ups', async ({ page }) => {
    test.setTimeout(150_000);
    const facilities = read('facilities.json');
    const markets = read('markets.json');
    // Reading the dataset under test: the markets the dock should show.
    const slugs = [...new Set<string>(facilities.map((f: { market_slug: string }) => f.market_slug))]
      .filter((s) => s in markets);
    expect(slugs.length).toBeGreaterThan(0);

    await page.goto('/');
    await expect(page.getByTestId('time-value')).toHaveText('2026');

    for (const slug of slugs) {
      await expect(page.getByTestId(`market-${slug}`)).toBeVisible();
      await expect(async () => {
        expect(num(await page.getByTestId(`live-${slug}`).textContent())).toBeCloseTo(markets[slug].live_mw, 1);
        expect(num(await page.getByTestId(`pipeline-${slug}`).textContent())).toBeCloseTo(markets[slug].pipeline_mw, 1);
      }).toPass();
    }
  });
});
