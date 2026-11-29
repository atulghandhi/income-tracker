import { expect, test, type Page } from "@playwright/test";

// Category budgets in the ledger (docs/ACTUAL_FEATURES_PLAN.md, F2), on desktop and phone.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("hasSeenLanding", "1");
    localStorage.setItem("onboardingComplete", "1");
    localStorage.setItem("gettingStartedDismissed", "1");
    localStorage.setItem("tutorialSeenPages", JSON.stringify(["dashboard", "settings", "ledger"]));
    localStorage.setItem("it_statement_notify", "off");
  });
  await page.goto("/ledger?sample=uk");
  await page.addStyleTag({
    content: "*, *::before, *::after { animation: none !important; transition: none !important; }",
  });
  await clearBudget(page, "Food");
});

test("the sample shows budgets working", async ({ page }) => {
  await page.goto("/ledger?sample=uk");
  await expect(page.locator(".expenseGroup").getByRole("meter").first()).toBeVisible();
});

const folder = (page: Page, name: string) =>
  page
    .locator(".expenseGroup")
    .filter({ has: page.locator(`input.categoryNameInput[value="${name}"]`) });

// The sample ships with budgets on its two biggest everyday categories; these tests start Food
// from none.
async function clearBudget(page: Page, name: string) {
  if (!(await folder(page, name).getByRole("meter").count())) return;
  const dialog = await openBudget(page, name);
  await dialog.getByRole("button", { name: "Remove budget" }).click();
  await expect(folder(page, name).getByRole("meter")).toHaveCount(0);
}

async function openBudget(page: Page, name: string) {
  const header = folder(page, name).locator(".expenseGroupHeader");
  // On a phone the button for an unset budget shows once the folder has focus.
  await header.locator("input.categoryNameInput").focus();
  await header.getByRole("button", { name: new RegExp(`(Set a budget for|Edit) ${name}`) }).click();
  return page.getByRole("dialog", { name: `Budget for ${name}` });
}

test("a budget shows on its folder, goes red when over, and can be removed with undo", async ({
  page,
}) => {
  const food = folder(page, "Food");
  const total = Number(
    (await food.locator(".expenseGroupHeader b").first().innerText()).replace(/[^0-9.]/g, ""),
  );
  expect(total).toBeGreaterThan(50);

  // Generous budget: on track.
  let dialog = await openBudget(page, "Food");
  await dialog.getByLabel("Amount per month").fill(String(Math.ceil(total) + 500));
  await dialog.getByRole("button", { name: "Set budget" }).click();
  await expect(dialog).toHaveCount(0);
  const meter = food.getByRole("meter", { name: "Food budget" });
  await expect(meter).toHaveClass(/good/);
  await expect(food.locator(".expenseGroupHeader")).toContainText(/left/);

  // Tight budget: over, in red.
  dialog = await openBudget(page, "Food");
  await dialog.getByLabel("Amount per month").fill("10");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(meter).toHaveClass(/danger/);
  await expect(food.locator(".expenseGroupHeader")).toContainText("over");

  // Privacy mode hides the figures but keeps the rail.
  await page
    .getByRole("button", { name: /hide amounts|privacy/i })
    .first()
    .click();
  await expect(food.locator(".categoryBudgetLeft, .categoryBudgetCaption").first()).toHaveClass(
    /masked/,
  );
  await page
    .getByRole("button", { name: /show amounts|privacy/i })
    .first()
    .click();

  // Remove it, then undo brings it back.
  dialog = await openBudget(page, "Food");
  await dialog.getByRole("button", { name: "Remove budget" }).click();
  await expect(meter).toHaveCount(0);
  await expect(page.locator(".undoToast")).toContainText("Food budget removed");
  await page.locator(".undoToast").getByRole("button", { name: /Undo/ }).click();
  await expect(food.getByRole("meter", { name: "Food budget" })).toHaveCount(1);
});

test("a renamed category keeps its budget", async ({ page }) => {
  const dialog = await openBudget(page, "Food");
  await dialog.getByLabel("Amount per month").fill("400");
  await dialog.getByRole("button", { name: "Set budget" }).click();
  const name = folder(page, "Food").locator("input.categoryNameInput");
  await name.fill("Groceries & eating out");
  await name.press("Enter");
  await expect(
    folder(page, "Groceries & eating out").getByRole("meter", {
      name: "Groceries & eating out budget",
    }),
  ).toHaveCount(1);
});

test("Escape closes the budget form without saving", async ({ page }) => {
  const dialog = await openBudget(page, "Food");
  await dialog.getByLabel("Amount per month").fill("123");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(folder(page, "Food").getByRole("meter")).toHaveCount(0);
});
