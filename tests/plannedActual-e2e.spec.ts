import { expect, test, type Page } from "@playwright/test";
import { primaryNav } from "./helpers/shell";

// Plans and actuals end to end (docs/PLANNED_VS_ACTUAL.md), on desktop and phone.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("hasSeenLanding", "1");
    localStorage.setItem("onboardingComplete", "1");
    localStorage.setItem("tutorialSeenPages", JSON.stringify(["ledger", "dashboard", "accounts", "goals", "settings"]));
    localStorage.setItem("it_statement_notify", "off");
  });
  await page.clock.install({ time: new Date(2026, 10, 10, 9) });
  await page.goto("/");
});

async function openView(page: Page, name: "Ledger" | "Accounts" | "Settings") {
  await (await primaryNav(page)).getByRole("button", { name, exact: true }).click();
}

async function addAccount(page: Page, name: string, balance: number, kind = "cash") {
  await openView(page, "Accounts");
  const editor = await openAddAccount(page);
  await editor.getByLabel("Account kind").selectOption(kind);
  await editor.getByLabel("Account name").fill(name);
  await editor.getByLabel("Current balance").fill(String(balance));
  await editor.getByRole("button", { name: "Add account" }).click();
  await expect(page.getByLabel(`Balance for ${name}`)).toHaveValue(String(balance));
}

const balanceOf = (page: Page, name: string) => page.locator(".ledgerAccountItem").filter({ hasText: name });

async function addExpense(page: Page, name: string, amount: number) {
  await page.locator(".panel.expense .addRow input[placeholder='What did you spend on?']").fill(name);
  const money = page.locator(".panel.expense .addRow .moneyInput input");
  await money.fill(String(amount));
  await money.press("Enter");
  await expect(page.locator(`[data-expense-name="${name}"]`)).toHaveCount(1);
}

test("a carried-forward row is a plan: it moves no balance until it is marked paid", async ({ page }) => {
  await addAccount(page, "Monzo", 1000);
  await openView(page, "Ledger");
  await addExpense(page, "Rent", 900);
  // Typed today in the current month: it happened, so the balance moves.
  await expect(balanceOf(page, "Monzo")).toHaveAttribute("aria-label", "Monzo, £100");

  // Next month the rent is copied forward as a plan, shown with a clock, and changes nothing.
  await page.getByRole("button", { name: "Next month" }).click();
  const rent = page.locator('[data-expense-name="Rent"]');
  await expect(rent).toHaveClass(/isPlanned/);
  await expect(balanceOf(page, "Monzo")).toHaveAttribute("aria-label", "Monzo, £100");

  // Its dot says why moving it would change nothing.
  await rent.locator(".accountDot").click({ force: true });
  await expect(page.locator(".accountToast")).toContainText("Balances unchanged");

  // Paying it early: marked paid today, and the money goes.
  await rent.getByRole("button", { name: /Mark as paid/ }).click();
  await expect(rent).not.toHaveClass(/isPlanned/);
  await expect(balanceOf(page, "Monzo")).toHaveAttribute("aria-label", "Monzo, -£800");
});

test("plans past their date are asked about once, and can count automatically", async ({ page }) => {
  await addAccount(page, "Monzo", 1000);
  await openView(page, "Ledger");
  await addExpense(page, "Gym", 30);
  await page.clock.runFor(2000); // let the save land

  // A month later the gym fee was copied forward on the 10th; on the 12th it is past its date.
  await page.clock.setSystemTime(new Date(2026, 11, 12, 9));
  await page.reload();
  await openView(page, "Ledger");
  const card = page.getByRole("article", { name: "Planned payments past their date" });
  await expect(card).toContainText("1 planned transaction is past its date");
  await expect(balanceOf(page, "Monzo")).toHaveAttribute("aria-label", "Monzo, £970");

  // Count them automatically: the card goes, the balance moves, and Settings shows the switch on.
  await card.getByRole("button", { name: "Count them automatically" }).click();
  await expect(card).toHaveCount(0);
  await expect(balanceOf(page, "Monzo")).toHaveAttribute("aria-label", "Monzo, £940");
  await openView(page, "Settings");
  await expect(page.getByRole("switch", { name: "Count plans as paid on their date" })).toHaveAttribute("aria-checked", "true");
});

test("a transfer on a statement moves both accounts, and the other statement's copy is a duplicate", async ({ page }) => {
  await addAccount(page, "Monzo", 1000);
  await addAccount(page, "Marcus saver", 5000, "savings");
  await openView(page, "Ledger");

  await page.getByLabel("Import a bank statement file").setInputFiles({
    name: "monzo.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(["Date,Description,Amount", "10/11/2026,TRANSFER TO MARCUS,-500.00", "10/11/2026,TESCO STORES 3412,-20.00"].join("\n")),
  });
  const dialog = page.getByRole("dialog", { name: "monzo.csv" });
  await expect(dialog.getByLabel("Other account for TRANSFER TO MARCUS")).toHaveValue(/.+/);
  await dialog.getByRole("button", { name: /^Import \d/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect(balanceOf(page, "Monzo")).toHaveAttribute("aria-label", "Monzo, £480");
  await expect(balanceOf(page, "Marcus saver")).toHaveAttribute("aria-label", "Marcus saver, £5,500");

  // The savings statement shows the same £500 arriving: already in, so it is flagged.
  await page.getByLabel("Import a bank statement file").setInputFiles({
    name: "marcus.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(["Date,Description,Amount", "10/11/2026,TRANSFER FROM MONZO,500.00"].join("\n")),
  });
  const second = page.getByRole("dialog", { name: "marcus.csv" });
  await second.getByLabel("Account these transactions belong to").selectOption({ label: "Marcus saver" });
  await expect(second.getByText("Already in from the Monzo statement")).toBeVisible();
  await expect(balanceOf(page, "Marcus saver")).toHaveAttribute("aria-label", "Marcus saver, £5,500");
});

test("the ledger never scrolls sideways with plans on show", async ({ page }) => {
  await addAccount(page, "Monzo", 1000);
  await openView(page, "Ledger");
  await addExpense(page, "Rent", 900);
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.locator('[data-expense-name="Rent"] .planButton')).toBeVisible();
  // Once the month-switch animation has settled.
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

// The Add account form lives in a popup opened from the button at the top of the Accounts page.
async function openAddAccount(page: Page) {
  await page.getByRole("button", { name: "Add account" }).click();
  const editor = page.getByRole("dialog", { name: "Add account" });
  await expect(editor).toBeVisible();
  return editor;
}
