import { expect, test, type Page } from "@playwright/test";

// Visual snapshots. The hero and alphabet canvases are rendered from the
// seeded propagate (Phase 6: deterministic, zero unseeded randomness), so the pixels
// are stable run-to-run on the same browser + platform. Playwright names
// snapshots per platform, so the repo keeps both baselines:
//   -linux.png  -> compared by CI's ubuntu runner
//   -win32.png  -> compared by `bun run e2e` on Windows
// Each platform only ever compares against its own baseline. The two baselines
// are not byte-identical: the same paths rasterize with sub-pixel antialiasing
// differences (<0.05% of pixels, max channel delta 7/255), so do not "fix" a
// cross-platform diff — only regenerate the baseline for the platform you ran.
//
// First-run note: if a snapshot does not exist yet, Playwright writes it and
// the test fails once ("A snapshot doesn't exist"); the next run compares
// against it. Keep the generated baselines in the repo.

// Same DOM-order caveat as smoke.spec.ts: the grid-builder canvas is also
// 480px wide, so the alphabet grid is the second 480px canvas.
const hero = (page: Page) => page.locator('canvas[width="520"]');
const alphabet = (page: Page) => page.locator('canvas[width="480"]').nth(1);
const heroCaption = /· chrome · \d+ cells · \d+ outline subPaths/;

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
