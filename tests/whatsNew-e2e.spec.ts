import { expect, test } from "@playwright/test";

// The Dashboard's What's new card for existing users (docs/ACTUAL_FEATURES_PLAN.md §4).

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("hasSeenLanding", "1");
    localStorage.setItem("onboardingComplete", "1");
    localStorage.setItem("gettingStartedDismissed", "1");
    localStorage.setItem("tutorialSeenPages", JSON.stringify(["dashboard", "settings", "ledger", "forecast"]));
    localStorage.setItem("it_statement_notify", "off");
    localStorage.setItem("it_widget_recs_seen", "1");
  });
  // Save the sample as this device's own ledger, then come back as someone who had it all along.
  await page.goto("/ledger?sample=uk");
  await expect(page.locator(".expenseGroup").first()).toBeVisible();
  // The sample is saved a moment after it loads; wait until the chip says so.
  await expect(page.locator(".saveStatusChip.saved")).toHaveCount(1, { timeout: 10_000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => localStorage.setItem("it_first_seen", "2000-01-01"));
});

test("shows once, Show me goes to the feature, and dismissing hides it for good", async ({ page }) => {
  await page.goto("/dashboard");
  const card = page.getByRole("region", { name: "What's new" });
  await expect(card).toBeVisible();
  await expect(card).toContainText("Budgets");
  await expect(card).toContainText("Forecast");

  await card.locator("li", { hasText: "Forecast" }).getByRole("button", { name: "Show me" }).click();
  await expect(page).toHaveURL(/\/forecast/);

  await page.goto("/dashboard");
  await expect(card).not.toContainText("Forecast");
  await card.getByRole("button", { name: "Dismiss what's new" }).click();
  await expect(card).toBeHidden();
  await page.reload();
  await expect(page.getByRole("region", { name: "What's new" })).toBeHidden();
});

test("the Settings switch turns it off", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("switch", { name: "Show what's new on the Dashboard" }).click();
  await page.goto("/dashboard");
  await expect(page.locator(".dashboardGrid, .widgetGrid").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "What's new" })).toBeHidden();
});
