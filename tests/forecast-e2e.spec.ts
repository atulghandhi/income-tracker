import { expect, test } from "@playwright/test";

// The Forecast tool (docs/ACTUAL_FEATURES_PLAN.md, F6), on desktop and phone.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("hasSeenLanding", "1");
    localStorage.setItem("onboardingComplete", "1");
    localStorage.setItem("gettingStartedDismissed", "1");
    localStorage.setItem(
      "tutorialSeenPages",
      JSON.stringify(["dashboard", "settings", "ledger", "forecast"]),
    );
    localStorage.setItem("it_statement_notify", "off");
  });
});

const headline = (page: import("@playwright/test").Page) =>
  page.locator(".forecastHeadline strong");

test("plays out the sample's futures and updates when the retirement age changes", async ({
  page,
}) => {
  await page.goto("/forecast?sample=uk");
  await expect(headline(page)).toHaveText(/of 10 futures|runs out around/, { timeout: 15_000 });
  const before = await headline(page).innerText();

  await expect(page.locator(".forecastPots")).toContainText("opens at 57");
  await expect(page.locator(".forecastChart")).toBeVisible();

  const stopWork = page.locator(".forecastField", { hasText: "Stop work at" }).locator("input");
  await stopWork.fill("55");
  await stopWork.press("Enter");
  await expect(headline(page)).not.toHaveText(before, { timeout: 15_000 });

  await page.getByRole("radio", { name: /Adventurous/ }).click();
  await expect(page.getByRole("radio", { name: /Adventurous/ })).toHaveAttribute(
    "aria-checked",
    "true",
  );

  // Never wider than the screen.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("with no investments it points to Accounts", async ({ page }) => {
  await page.goto("/forecast");
  await expect(page.getByText("Nothing to forecast yet")).toBeVisible();
  await page.getByText("Nothing to forecast yet").click();
  await expect(page).toHaveURL(/\/accounts/);
});
