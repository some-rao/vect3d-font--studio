import { expect, test, type Page } from "@playwright/test";

// The Studio page has three canvases in DOM order: the hero specimen (520),
// the grid-builder canvas (480), and the alphabet grid (480). Width alone
// does not disambiguate the two 480px canvases, so the alphabet grid is the
// second 480px canvas.
const hero = (page: Page) => page.locator('canvas[width="520"]');
const alphabet = (page: Page) => page.locator('canvas[width="480"]').nth(1);
const heroCaption = /— chrome — \d+ cells, \d+ outline subPaths/;

test("studio mounts as the default tab with hero specimen and alphabet grid", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Studio (Phase 3)" })).toBeVisible();
  await expect(page.getByText("Studio — Phase 3")).toBeVisible();
  await expect(hero(page)).toBeVisible();
  // First paint computes synchronously (Phase 6), so the caption is present
  // once the page loads — no waiting on the worker for the initial render.
  await expect(page.getByText(heroCaption)).toBeVisible();
  await expect(page.getByText("Alphabet — click a glyph to select it")).toBeVisible();
  await expect(alphabet(page)).toBeVisible();
});

test("clicking the alphabet grid selects a glyph", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(heroCaption)).toBeVisible();
  const grid = alphabet(page);
  await expect(grid).toBeVisible();
  // The grid is 6x6 over a 480px canvas, so each cell is 80px. Glyph "B" is
  // index 1 (col 1, row 0); its cell center is at (120, 40).
  await grid.click({ position: { x: 120, y: 40 } });
  await expect(page.getByText(/^B — chrome — \d+ cells, \d+ outline subPaths/)).toBeVisible();
  await expect(page.getByText("Grid builder — B: click to paint, drag to draw")).toBeVisible();
});

test("moving a DNA slider recomputes the alphabet in the worker", async ({ page }) => {
  await page.goto("/");
  const caption = page.getByText(heroCaption);
  await expect(caption).toBeVisible();
  const before = await caption.textContent();
  // Resolution 20 -> 32 is the most expensive recompute (~750ms on the
  // reference VM), so the "computing…" indicator is visible long enough to
  // observe with Playwright's polling — no fixed sleeps.
  await page.getByLabel(/Resolution/).fill("32");
  await expect(page.getByText("computing…")).toBeVisible({ timeout: 5_000 });
  await expect(page.getByText("computing…")).toBeHidden({ timeout: 10_000 });
  await expect(caption).not.toHaveText(before ?? "");
});

test("export panel lists all formats with the export action enabled", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Export — Phase 4")).toBeVisible();
  for (const format of ["ot-svg-otf", "colrv1-ttf", "colrv1-woff2", "svg-sprites", "png-sprites"]) {
    await expect(page.getByLabel(format)).toBeChecked();
  }
  await expect(page.getByRole("button", { name: "Export", exact: true })).toBeEnabled();
});

test("grid lab and geometry lab tabs render", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Grid Lab (Phase 2)" }).click();
  await expect(page.getByText("Grid Lab — Phase 2")).toBeVisible();
  await page.getByRole("button", { name: "Geometry Lab (Phase 1)" }).click();
  await expect(page.getByText("Geometry Lab — Phase 1")).toBeVisible();
  await expect(page.getByText("All materials, same glyph")).toBeVisible();
  await page.getByRole("button", { name: "Studio (Phase 3)" }).click();
  await expect(page.getByText("Studio — Phase 3")).toBeVisible();
});
