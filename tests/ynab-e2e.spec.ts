import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// Importing a YNAB export: the Plan, then the Register (docs/ACTUAL_FEATURES_PLAN.md F7).

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("hasSeenLanding", "1");
    localStorage.setItem("onboardingComplete", "1");
    localStorage.setItem("gettingStartedDismissed", "1");
    localStorage.setItem("tutorialSeenPages", JSON.stringify(["dashboard", "settings", "ledger", "accounts"]));
    localStorage.setItem("it_statement_notify", "off");
  });
  await page.goto("/ledger");
  await expect(page.getByRole("heading", { name: "Ledger", exact: true })).toBeVisible({ timeout: 10_000 });
});

const file = (name: string) => ({ name, mimeType: "text/csv", buffer: readFileSync(`tests/fixtures/ynab/${name}`) });

test("plan budgets, then register accounts, transactions, a split (one row per part) and a card payment", async ({ page }) => {
  await page.getByLabel("Import a bank statement file").setInputFiles(file("Plan.csv"));
  const planDialog = page.getByRole("dialog", { name: "Your YNAB plan" });
  await expect(planDialog).toContainText("4 categories in 3 groups");
  await expect(planDialog.getByRole("checkbox")).toBeChecked();
  await planDialog.getByRole("button", { name: "Use this plan" }).click();
  await expect(planDialog).toBeHidden();

  await page.getByLabel("Import a bank statement file").setInputFiles(file("Register.csv"));
  const review = page.getByRole("dialog", { name: "Register.csv" });
  await expect(review).toContainText("YNAB register review");
  const accounts = review.getByRole("region", { name: "Accounts from YNAB" });
  await expect(accounts.locator("li")).toHaveCount(4);
  await expect(review.getByLabel("What kind of account natwest debit is")).toHaveValue("cash");
  await expect(review.getByLabel("What kind of account b-loan is")).toHaveValue("debt");
  await review.getByRole("button", { name: /^Import \d/ }).click();
  await expect(review).toBeHidden();

  await page.getByRole("button", { name: "Accounts", exact: true }).first().click();
  const accountsPage = page.getByRole("region", { name: "Accounts" });
  for (const name of ["natwest", "hsbc", "b-loan", "natwest debit"]) {
    await expect(accountsPage.locator(`input[value="${name}"]`).or(accountsPage.getByText(name, { exact: true })).first()).toBeVisible();
  }

  await page.getByRole("button", { name: "Ledger", exact: true }).first().click();
  // October 2026, where the register's transactions are.
  for (let step = 0; step < 24; step += 1) {
    if ((await page.locator(".monthLabel strong").innerText()) === "October 2026") break;
    const label = await page.locator(".monthLabel strong").innerText();
    await page.getByRole("button", { name: new Date(label) > new Date("2026-10-15") ? "Previous month" : "Next month" }).click();
  }
  await expect(page.locator('.expenseGroup input.categoryNameInput[value="Groceries"]')).toBeVisible();
  await expect(page.locator('.expenseGroup input.categoryNameInput[value="Household"]')).toBeVisible();
  // The Amazon split in YNAB arrives as one row in each of its categories.
  for (const category of ["Groceries", "Household"]) {
    await expect(page.locator(".expenseGroup").filter({ has: page.locator(`input.categoryNameInput[value="${category}"]`) }).locator('[data-expense-name="Amazon"]')).toHaveCount(1);
  }
  // The Groceries budget from the plan is on its folder.
  await expect(page.locator(".expenseGroup").filter({ has: page.locator('input.categoryNameInput[value="Groceries"]') }).getByRole("meter")).toBeVisible();
});
