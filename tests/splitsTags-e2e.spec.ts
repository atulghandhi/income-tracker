import { expect, test, type Page } from "@playwright/test";

// Splitting a transaction and searching by tag in the Ledger (docs/ACTUAL_FEATURES_PLAN.md, F8).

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

const folder = (page: Page, name: string) => page.locator(".expenseGroup").filter({ has: page.locator(`input.categoryNameInput[value="${name}"]`) });
const folderTotal = async (page: Page, name: string) =>
  Number((await folder(page, name).locator(".expenseGroupHeader b").first().innerText()).replace(/[^0-9.]/g, ""));

test("split a row across two categories, see the part counted in the other folder, then undo it", async ({ page }) => {
  const groceries = folder(page, "Food").locator(".financeRow", { has: page.locator('input[value="Groceries"]') }).first();
  const amount = Number(await groceries.getByLabel("Expense amount").inputValue());
  const travelBefore = await folderTotal(page, "Travel");

  await groceries.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Split across categories" }).click();
  const editor = page.getByRole("dialog", { name: "Split Groceries" });
  await expect(editor).toBeVisible();
  await expect(editor.getByRole("button", { name: "Save split" })).toBeDisabled();

  await editor.getByLabel("Part 1 amount").fill(String(amount - 25));
  await expect(editor.locator(".splitLeft")).toContainText("left to assign");
  await editor.getByLabel("Part 2 category").fill("Travel");
  await editor.getByLabel("Part 2 amount").fill("25");
  await expect(editor.locator(".splitLeft")).toHaveText("Adds up");
  await editor.getByRole("button", { name: "Save split" }).click();
  await expect(editor).toBeHidden();

  await expect(folder(page, "Travel").locator(".splitIncoming")).toContainText("Groceries");
  expect(await folderTotal(page, "Travel")).toBeCloseTo(travelBefore + 25, 2);
  await expect(groceries.locator(".splitBadge")).toBeVisible();

  await groceries.locator(".splitBadge").click();
  await page.getByRole("dialog", { name: "Split Groceries" }).getByRole("button", { name: "Undo split" }).click();
  await expect(folder(page, "Travel").locator(".splitIncoming")).toHaveCount(0);
  expect(await folderTotal(page, "Travel")).toBeCloseTo(travelBefore, 2);
});

test("searching #holiday shows tagged rows and the tag's total across months", async ({ page }) => {
  await page.getByLabel("Search transactions").fill("#holiday");
  const summary = page.locator(".tagSummary");
  await expect(summary).toContainText("#holiday");
  await expect(summary).toContainText("2 transactions across 2 months");
  await summary.getByRole("button", { name: "Clear" }).click();
  await expect(summary).toBeHidden();
});
