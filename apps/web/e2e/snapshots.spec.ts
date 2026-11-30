import { expect, test, type Page } from "@playwright/test";

// Visual snapshots. The hero and alphabet canvases are rendered from the
// seeded propagate (Phase 6: deterministic, zero unseeded randomness), so the pixels
// are stable run-to-run on the same browser + platform. Playwright names
// snapshots per platform, so one commit covers CI's linux runner.
//
// First-run note: if a snapshot does not exist yet, Playwright writes it and
// the test fails once ("A snapshot doesn't exist"); the next run compares
// against it. Baselines were generated on this VM (linux) on 2026-11-30 and
// live in apps/web/e2e/snapshots.spec.ts-snapshots/ — keep them in the repo
// when it is pushed, so CI compares against the same pixels.

// Same DOM-order caveat as smoke.spec.ts: the grid-builder canvas is also
// 480px wide, so the alphabet grid is the second 480px canvas.
const hero = (page: Page) => page.locator('canvas[width="520"]');
const alphabet = (page: Page) => page.locator('canvas[width="480"]').nth(1);
const heroCaption = /— chrome — \d+ cells, \d+ outline subPaths/;

test("hero specimen snapshot", async ({ page }) => {
  await page.goto("/");
  await expect(hero(page)).toBeVisible();
  await expect(page.getByText(heroCaption)).toBeVisible();
  await expect(hero(page)).toHaveScreenshot("hero-specimen.png");
});

test("alphabet grid snapshot", async ({ page }) => {
  await page.goto("/");
  await expect(alphabet(page)).toBeVisible();
  await expect(page.getByText(heroCaption)).toBeVisible();
  await expect(alphabet(page)).toHaveScreenshot("alphabet-grid.png");
});
