import { readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

// Every calculator page runs its script without an error. A stray apostrophe in one calculator's
// copy once broke its whole script on the live site; scripts/check-seo.mjs now refuses such a
// build, and this checks the pages actually work in a browser.

const calculators = readdirSync(new URL("../public/tools/", import.meta.url)).filter((name) => name.endsWith(".html") && name !== "index.html");

test("Spend per day until payday works out a daily figure", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/tools/spend-per-day-until-payday-calculator.html");
  // 420 in the bank, 60 of bills, 12 days to go: 360 / 12 = £30 a day.
  await expect(page.locator("#calc-out")).toContainText("£30");
  await expect(page.locator("#calc-out")).toContainText("a day");
  await page.locator("#days").fill("10");
  await page.locator("#days").dispatchEvent("input");
  await expect(page.locator("#calc-out")).toContainText("£36");
  expect(errors).toEqual([]);
});

test("every calculator page loads without a script error", async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), "Same pages and scripts on phones; once is enough.");
  test.slow();
  const failures: string[] = [];
  for (const name of calculators) {
    const errors: string[] = [];
    const onError = (error: Error) => errors.push(error.message);
    page.on("pageerror", onError);
    await page.goto(`/tools/${name}`);
    await page.waitForLoadState("load");
    page.off("pageerror", onError);
    if (errors.length) failures.push(`${name}: ${errors.join("; ")}`);
  }
  expect(calculators.length).toBeGreaterThan(10);
  expect(failures).toEqual([]);
});
