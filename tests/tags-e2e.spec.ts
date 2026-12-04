import { expect, test } from "@playwright/test";

// Searching by tag in the Ledger (docs/ACTUAL_FEATURES_PLAN.md, F8).

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("hasSeenLanding", "1");
    localStorage.setItem("onboardingComplete", "1");
    localStorage.setItem("gettingStartedDismissed", "1");
    localStorage.setItem("tutorialSeenPages", JSON.stringify(["dashboard", "settings", "ledger"]));
    localStorage.setItem("it_statement_notify", "off");
  });
  await page.goto("/ledger?sample=uk");
  await page.addStyleTag({ content: "*, *::before, *::after { animation: none !important; transition: none !important; }" });
});

test("searching #holiday shows tagged rows and the tag's total across months", async ({ page }) => {
  await page.getByLabel("Search transactions").fill("#holiday");
  const summary = page.locator(".tagSummary");
  await expect(summary).toContainText("#holiday");
  await expect(summary).toContainText("2 transactions across 2 months");
  await summary.getByRole("button", { name: "Clear" }).click();
  await expect(summary).toBeHidden();
});
