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

test.describe('phone layout (390 x 844)', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'phone-390', 'narrow layout is only asserted on the phone project');
  });

  type Box = { x: number; y: number; width: number; height: number };
  const overlaps = (a: Box, b: Box) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

  test('dock is visible, chrome does not overlap, attribution is lifted clear', async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-map-ready', 'true', { timeout: 120_000 });

    const dock = page.getByTestId('time-dock');
    await expect(dock).toBeVisible();
    const dockBox = (await dock.boundingBox())!;
    expect(dockBox.x + dockBox.width).toBeLessThanOrEqual(390);
    expect(dockBox.y + dockBox.height).toBeLessThanOrEqual(844);
    expect(dockBox.width).toBeGreaterThan(390 - 24);

    // The legend is behind its button until asked for.
    await expect(page.getByTestId('legend')).toBeHidden();
    const toggle = page.getByTestId('legend-toggle');
    await expect(toggle).toBeVisible();

    const boxes: Record<string, Box> = {
      headline: (await page.getByTestId('headline-block').boundingBox())!,
      controls: (await page.getByTestId('control-stack').boundingBox())!,
      legendButton: (await toggle.boundingBox())!,
      dock: dockBox,
    };
    const names = Object.keys(boxes);
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        expect(overlaps(boxes[names[i]!]!, boxes[names[j]!]!), `${names[i]} overlaps ${names[j]}`).toBe(false);
      }
    }

    // Attribution is still there, and sits above the dock.
    const attribution = page.locator('.mapboxgl-ctrl-attrib').first();
    await expect(attribution).toBeVisible();
    const attrBox = (await attribution.boundingBox())!;
    expect(attrBox.y + attrBox.height).toBeLessThanOrEqual(dockBox.y);
    expect(overlaps(attrBox, boxes.legendButton!)).toBe(false);

    // Opening the legend does not cover the dock.
    await toggle.click();
    const legend = page.getByTestId('legend');
    await expect(legend).toBeVisible();
    const legendBox = (await legend.boundingBox())!;
    expect(overlaps(legendBox, dockBox)).toBe(false);
    expect(legendBox.x).toBeGreaterThanOrEqual(0);
    expect(legendBox.x + legendBox.width).toBeLessThanOrEqual(390);
  });

  test('the slider moves the year and the shown count', async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto('/');
    await expect(page.getByTestId('time-value')).toHaveText('2026');
    const note = page.getByTestId('scrub-note');
    const before = await note.textContent();

    await page.getByTestId('time-slider').fill('2010');
    await expect(page.getByTestId('time-value')).toHaveText('2010');
    await expect(note).not.toHaveText(before ?? '');
  });

  test('opening a facility shows the detail panel at full width', async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto('/?e2e');
    await expect(page.locator('html')).toHaveAttribute('data-map-ready', 'true', { timeout: 120_000 });
    await expect(page.getByTestId('detail-sidebar')).toHaveAttribute('data-open', 'false');

    // An isolated facility, so the tap lands on one marker only.
    const facilities = read('facilities.json') as Array<{ slug: string; lat: number; lng: number }>;
    const target = facilities.find((f) => f.slug === 'keppel-data-centres-dc-johor-1-kulai')!;
    await expect(async () => {
      const pt = await page.evaluate(
        ([lng, lat]) => {
          const m = (window as unknown as { __map: { project(c: [number, number]): { x: number; y: number } } }).__map;
          const p = m.project([lng!, lat!]);
          return { x: p.x, y: p.y };
        },
        [target.lng, target.lat],
      );
      expect(pt.x).toBeGreaterThan(0);
      expect(pt.x).toBeLessThan(390);
      expect(pt.y).toBeGreaterThan(0);
      expect(pt.y).toBeLessThan(844);
      await page.mouse.click(pt.x, pt.y);
      await expect(page.getByTestId('detail-sidebar')).toHaveAttribute('data-open', 'true', { timeout: 2_000 });
    }).toPass();

    const panel = page.getByTestId('detail-sidebar');
    await expect(panel).toBeVisible();
    await expect.poll(async () => (await panel.boundingBox())?.width).toBe(390);
    await expect.poll(async () => (await panel.boundingBox())?.height).toBe(844);

    await page.getByTestId('detail-close').click();
    await expect(panel).toHaveAttribute('data-open', 'false');
  });
});
