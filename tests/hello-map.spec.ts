import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

/**
 * Smoke test for a fresh template. Deliberately knows nothing about the demo
 * points or the kit components, so it keeps passing while a project replaces
 * them. Project-specific tests belong in their own spec file.
 */
test.describe('smoke', () => {
  test('map loads with no console errors', async ({ page }) => {
    // Software-rendered WebGL on a busy CI box or laptop can take a minute or two.
    test.setTimeout(150_000);
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/');

    await expect(page.getByTestId('map-root')).toBeVisible();
    await expect(page.getByTestId('map-error')).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('data-map-ready', 'true', { timeout: 120_000 });
    await expect(page.locator('.mapboxgl-canvas').first()).toBeVisible();

    expect(errors, `console errors:\n${errors.join('\n')}`).toEqual([]);
  });

  test('sample data file parses', async () => {
    const raw = readFileSync(new URL('../data-source/sample-dataset.json', import.meta.url), 'utf8');
    const data = JSON.parse(raw);
    expect(Array.isArray(data.singapore)).toBe(true);
    expect(Array.isArray(data.johor)).toBe(true);
    expect(data.singapore.length).toBeGreaterThan(0);
    expect(data.johor.length).toBeGreaterThan(0);
    expect(data.market_totals).toBeTruthy();
  });
});
