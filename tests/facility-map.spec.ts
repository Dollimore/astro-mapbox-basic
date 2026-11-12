import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const read = (f: string) => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8'));
const markets: Record<string, { live_mw: number; pipeline_mw: number }> = read('markets.json');
const num = (s: string | null) => Number((s ?? '').replace(/,/g, ''));

test.describe('capacity dock', () => {
  test('dock figures at 2026 equal the published figures', async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-map-ready', 'true', { timeout: 120_000 });
    await expect(page.getByTestId('time-value')).toHaveText('2026');
    for (const [slug, published] of Object.entries(markets)) {
      await expect.poll(async () => num(await page.getByTestId(`live-${slug}`).textContent())).toBeCloseTo(published.live_mw, 1);
      await expect.poll(async () => num(await page.getByTestId(`pipeline-${slug}`).textContent())).toBeCloseTo(published.pipeline_mw, 1);
    }
    await expect(page.getByText('Showing published totals')).toHaveCount(0);
  });
});
