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
      await expect.poll(async () => num(await page.getByTestId(`live-${slug}`).textContent()), { timeout: 60_000 }).toBeCloseTo(published.live_mw, 1);
      await expect.poll(async () => num(await page.getByTestId(`pipeline-${slug}`).textContent()), { timeout: 60_000 }).toBeCloseTo(published.pipeline_mw, 1);
    }
    await expect(page.getByText('Showing published totals')).toHaveCount(0);
  });
});

test.describe('phone layout (390 x 844)', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone-390', 'runs once, in the 390 px project');
    test.setTimeout(150_000);
    await page.goto('/?e2e');
    await expect(page.locator('html')).toHaveAttribute('data-map-ready', 'true', { timeout: 120_000 });
  });

  test('the dock is visible and spans the width', async ({ page }) => {
    const box = (await page.getByTestId('time-dock').boundingBox())!;
    expect(box.width).toBeGreaterThan(390 - 24);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
  });

  test('the slider works', async ({ page }) => {
    await page.getByTestId('time-slider').fill('2019');
    await expect(page.getByTestId('time-value')).toHaveText('2019');
    await expect(page.getByTestId('scrub-note')).toContainText('of 20');
  });

  test('opening a facility shows the detail panel at full width', async ({ page }) => {
    // Markers are canvas-drawn, so project a facility's coordinate to the screen.
    await expect
      .poll(() => page.evaluate(() => (window as any).__map.queryRenderedFeatures({ layers: ['facilities-pins'] }).length), { timeout: 60_000 })
      .toBeGreaterThan(0);
    const pt = await page.evaluate(() => {
      const m = (window as any).__map;
      const f = m.queryRenderedFeatures({ layers: ['facilities-pins'] }).find((x: any) => !String(x.properties.slug).startsWith('stack:'));
      const p = m.project(f.geometry.coordinates);
      return { x: p.x, y: p.y };
    });
    await page.mouse.click(pt.x, pt.y);
    const panel = page.getByTestId('detail-sidebar');
    await expect(panel).toHaveAttribute('data-open', 'true');
    const box = (await panel.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(389);
    await page.getByTestId('detail-close').click();
    await expect(panel).toHaveAttribute('data-open', 'false');
  });
});
