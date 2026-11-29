import { expect, test } from "@playwright/test";

// The rule editor in Settings (docs/ACTUAL_FEATURES_PLAN.md, F5), on desktop and phone.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("hasSeenLanding", "1");
    localStorage.setItem("onboardingComplete", "1");
    localStorage.setItem("gettingStartedDismissed", "1");
    localStorage.setItem("tutorialSeenPages", JSON.stringify(["dashboard", "settings", "ledger"]));
    localStorage.setItem("it_statement_notify", "off");
  });
  await page.goto("/settings?sample=uk");
  await page.addStyleTag({
    content: "*, *::before, *::after { animation: none !important; transition: none !important; }",
  });
});

test("make a rule with two conditions, see it as a sentence, edit it and delete it", async ({
  page,
}) => {
  await page.getByRole("button", { name: "New rule" }).click();
  const editor = page.getByRole("dialog", { name: "New rule" });
  await expect(editor).toBeVisible();

  // An empty rule says what is missing instead of saving.
  await editor.getByRole("button", { name: "Save rule" }).click();
  await expect(editor.getByText("Type the text to look for.")).toBeVisible();

  await editor.getByLabel("Condition 1: value").fill("tesco");
  await editor.getByRole("button", { name: "Add a condition" }).click();
  await editor.getByLabel("Condition 2: how to compare").selectOption("gt");
  await editor.getByLabel("Condition 2: value").fill("30");
  await expect(editor.getByLabel("Which conditions must be true")).toHaveValue("all");
  await editor.getByLabel("Category").fill("Big shops");
  await expect(editor.locator(".ruleMatchCount")).toContainText(/Matches|Nothing in your ledger/);
  await editor.getByRole("button", { name: "Save rule" }).click();
  await expect(editor).toBeHidden();

  const row = page.locator(".learnedRulesPanel li.conditionRule").first();
  await expect(row).toContainText("When name contains “tesco” and amount is over £30");
  await expect(row).toContainText("→ Big shops");

  await row.getByRole("button", { name: /Edit rule/ }).click();
  const edit = page.getByRole("dialog", { name: "Edit rule" });
  await edit.getByLabel("Which conditions must be true").selectOption("any");
  await edit.getByRole("button", { name: "Save rule" }).click();
  await expect(row).toContainText("When name contains “tesco” or amount is over £30");

  await row.getByRole("button", { name: /Edit rule/ }).click();
  await page
    .getByRole("dialog", { name: "Edit rule" })
    .getByRole("button", { name: "Delete rule" })
    .click();
  await expect(page.locator(".learnedRulesPanel li.conditionRule")).toHaveCount(0);
});

test("an invalid regular expression is explained, and Escape closes the editor", async ({
  page,
}) => {
  await page.getByRole("button", { name: "New rule" }).click();
  const editor = page.getByRole("dialog", { name: "New rule" });
  await editor.getByLabel("Condition 1: how to compare").selectOption("matches");
  await editor.getByLabel("Condition 1: value").fill("(tesco");
  await editor.getByLabel("Category").fill("Food");
  await editor.getByRole("button", { name: "Save rule" }).click();
  await expect(editor.getByText("That pattern isn’t a valid regular expression.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(editor).toBeHidden();
});
