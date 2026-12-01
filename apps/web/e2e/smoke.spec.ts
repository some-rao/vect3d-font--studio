import { expect, test, type Page } from "@playwright/test";

// The Studio page has three canvases: the hero specimen (520), the
// grid-builder canvas (480) and the alphabet grid (480). The grid builder is
// rendered before the alphabet in DOM order, so the alphabet is the second
// 480px canvas.
const hero = (page: Page) => page.locator('canvas[width="520"]');
const builder = (page: Page) => page.locator('canvas[width="480"]').first();
const alphabet = (page: Page) => page.locator('canvas[width="480"]').nth(1);
const heroCaption = /· chrome · \d+ cells · \d+ outline subPaths/;

test("studio mounts as the default tab with hero specimen and alphabet grid", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Studio", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Studio" })).toBeVisible();
  await expect(hero(page)).toBeVisible();
  // First paint computes synchronously, so the caption is present once the
  // page loads — no waiting on the worker for the initial render.
  await expect(page.getByText(heroCaption)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Alphabet" })).toBeVisible();
  await expect(alphabet(page)).toBeVisible();
  await expect(builder(page)).toBeVisible();
});

test("clicking the alphabet grid selects a glyph", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(heroCaption)).toBeVisible();
  const grid = alphabet(page);
  await expect(grid).toBeVisible();
  // The grid is 6x6 over a 480px canvas, so each cell is 80px. Glyph "B" is
  // index 1 (col 1, row 0); its cell center is at (120, 40).
  await grid.click({ position: { x: 120, y: 40 } });
  await expect(page.getByText(/^B · chrome ·/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Grid builder" })).toBeVisible();
});

test("painting a cell marks the glyph as edited", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(heroCaption)).toBeVisible();
  const canvas = builder(page);
  await expect(canvas).toBeVisible();
  await canvas.click({ position: { x: 240, y: 240 } });
  await expect(page.getByText("Edited", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reset glyph" })).toBeVisible();
});

test("moving a DNA slider recomputes the alphabet in the worker", async ({ page }) => {
  await page.goto("/");
  const caption = page.getByText(heroCaption);
  await expect(caption).toBeVisible();
  const before = await caption.textContent();
  // Resolution 20 -> 32 is the most expensive recompute, so the busy
  // indicator is visible long enough to observe with Playwright's polling.
  await page.getByLabel(/Resolution/).fill("32");
  await expect(page.getByText("Recomputing alphabet…")).toBeVisible({ timeout: 5_000 });
  await expect(page.getByText("Recomputing alphabet…")).toBeHidden({ timeout: 10_000 });
  await expect(caption).not.toHaveText(before ?? "");
});

test("export panel lists all formats with the compile action enabled", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Export" })).toBeVisible();
  const boxes = page.getByRole("checkbox");
  await expect(boxes).toHaveCount(5);
  for (let i = 0; i < 5; i++) await expect(boxes.nth(i)).toBeChecked();
  await expect(page.getByRole("button", { name: "Compile fonts" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Download recipe" })).toBeEnabled();
});

test("grid lab and geometry lab tabs render", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Grid Lab", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Grid Lab" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Alphabet" })).toBeVisible();

  await page.getByRole("button", { name: "Geometry Lab", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Geometry Lab" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Materials" })).toBeVisible();

  await page.getByRole("button", { name: "Studio", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Studio" })).toBeVisible();
});
