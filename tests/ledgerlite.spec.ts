import { expect, test, type Locator, type Page } from "@playwright/test";
import { useFullDashboard } from "./helpers/dashboard";
import { primaryNav } from "./helpers/shell";

// Core ledger behaviour in the app shell: keyboard-first entry, quick add,
// grouping, CSV review, accounts and the dashboard's insight widgets. Skips the marketing landing and
// the first-run wizard so each test starts on an empty dashboard.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("hasSeenLanding", "1");
    localStorage.setItem("onboardingComplete", "1");
  });
});

const INCOME_SOURCE = ".panel.income .addRow input[placeholder='Income source, e.g. Salary']";
const INCOME_AMOUNT = ".panel.income .addRow .moneyInput input";
const EXPENSE_NAME = ".panel.expense .addRow input[placeholder='What did you spend on?']";
const EXPENSE_AMOUNT = ".panel.expense .addRow .moneyInput input";

async function inputValues(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
}

// Phones pin the quick-add bar to the bottom and the annual rail below it, so Playwright's
// own "scroll into view if needed" can leave a target underneath them. Centre it, then click.
async function tap(locator: Locator) {
  await locator.waitFor();
  await locator.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  let box = await locator.boundingBox();
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await locator.page().waitForTimeout(120);
    const next = await locator.boundingBox();
    if (box && next && Math.abs(box.x - next.x) < 0.5 && Math.abs(box.y - next.y) < 0.5) break;
    box = next;
  }
  await locator.page().mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
}

async function openView(page: Page, name: "Dashboard" | "Ledger" | "Accounts" | "Goals" | "Settings") {
  const nav = await primaryNav(page);
  const item = nav.getByRole("button", { name, exact: true });
  // A new user's sidebar leaves Goals under More tools until it is added.
  await expect(nav.getByRole("button", { name: "Dashboard", exact: true })).toBeVisible();
  if (name === "Goals" && !(await item.isVisible())) {
    await nav.getByRole("button", { name: /^More tools/ }).click();
    await nav.getByRole("button", { name: `Add ${name} to sidebar` }).click();
  }
  await item.click();
}

async function openLedger(page: Page) {
  await page.goto("/");
  await openView(page, "Ledger");
  await expect(page.locator(INCOME_SOURCE)).toBeVisible();
}

async function addIncome(page: Page, source: string, amount: number) {
  await page.locator(INCOME_SOURCE).fill(source);
  await page.locator(INCOME_AMOUNT).fill(String(amount));
  await page.locator(INCOME_AMOUNT).press("Enter");
  await expect.poll(() => inputValues(page, "input[aria-label='Income source']")).toContain(source);
  // The app hands focus back to the add row on the next frame; wait for that so the
  // next action cannot be redirected into the add row.
  await expect(page.locator(INCOME_SOURCE)).toBeFocused();
}

async function addExpense(page: Page, name: string, amount: number) {
  await page.locator(EXPENSE_NAME).fill(name);
  await page.locator(EXPENSE_AMOUNT).fill(String(amount));
  await page.locator(EXPENSE_AMOUNT).press("Enter");
  await expect.poll(() => inputValues(page, "input[aria-label='Expense name']")).toContain(name);
  // The app hands focus back to the add row on the next frame; wait for that so a
  // fill into another field straight afterwards cannot be redirected into the add row.
  await expect(page.locator(EXPENSE_NAME)).toBeFocused();
}

async function groupExpenses(page: Page, first: string, second: string, category: string) {
  await page.getByRole("button", { name: `Select ${first} for grouping` }).click();
  await page.getByRole("button", { name: `Select ${second} for grouping` }).click();
  const nameInput = page.locator("input[aria-label='Category name']").first();
  await nameInput.fill(category);
  await nameInput.blur();
  await expect.poll(() => inputValues(page, "input[aria-label='Category name']")).toContain(category);
}

async function uploadCsv(page: Page, csv: string) {
  await page.getByLabel("Import a bank statement file").setInputFiles({
    name: "bank.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
}

async function addDebtAccount(
  page: Page,
  account: { name: string; balance: number; limit: number; apr: number; promoMonths: number; payment: number; dueDay: number },
) {
  await openView(page, "Accounts");
  const editor = await openAddAccount(page);
  await editor.getByLabel("Account kind").selectOption("debt");
  await editor.getByLabel("Account name").fill(account.name);
  await editor.getByLabel("Current balance").fill(String(account.balance));
  await editor.getByLabel("Credit limit").fill(String(account.limit));
  await editor.getByLabel("Interest rate (APR) %").fill(String(account.apr));
  await editor.getByLabel("Promo months").fill(String(account.promoMonths));
  await editor.getByLabel("Monthly payment").fill(String(account.payment));
  await editor.getByLabel("Payment due day").fill(String(account.dueDay));
  await editor.getByRole("button", { name: "Add account" }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByLabel(`Balance for ${account.name}`)).toHaveValue(String(account.balance));
}

// The Add account form lives in a popup opened from the button at the top of the Accounts page.
async function openAddAccount(page: Page) {
  await page.getByRole("button", { name: "Add account" }).click();
  const editor = page.getByRole("dialog", { name: "Add account" });
  await expect(editor).toBeVisible();
  return editor;
}

test.describe("Ledger", () => {
  test("Enter adds an entry and puts the cursor back in the first field", async ({ page }) => {
    await openLedger(page);
    await expect(page.getByText("Start with income")).toBeVisible();

    // Enter on the name with no amount moves to the amount field.
    await page.locator(INCOME_SOURCE).fill("QA bonus");
    await page.locator(INCOME_SOURCE).press("Enter");
    await expect(page.locator(INCOME_AMOUNT)).toBeFocused();

    // Enter on the amount adds the entry and returns focus to the name, cleared.
    await page.locator(INCOME_AMOUNT).fill("250");
    await page.locator(INCOME_AMOUNT).press("Enter");
    await expect(page.locator(INCOME_SOURCE)).toBeFocused();
    await expect(page.locator(INCOME_SOURCE)).toHaveValue("");
    await expect.poll(() => inputValues(page, "input[aria-label='Income source']")).toContain("QA bonus");

    // Same rhythm for expenses, several in a row without touching the mouse.
    for (const [name, amount] of [["QA coffee", "45"], ["QA lunch", "18"], ["QA hosting", "12"]] as const) {
      await page.locator(EXPENSE_NAME).fill(name);
      await page.locator(EXPENSE_NAME).press("Enter");
      await expect(page.locator(EXPENSE_AMOUNT)).toBeFocused();
      await page.locator(EXPENSE_AMOUNT).fill(amount);
      await page.locator(EXPENSE_AMOUNT).press("Enter");
      await expect(page.locator(EXPENSE_NAME)).toBeFocused();
      await expect(page.locator(EXPENSE_NAME)).toHaveValue("");
    }
    await expect.poll(() => inputValues(page, "input[aria-label='Expense name']")).toEqual(
      expect.arrayContaining(["QA coffee", "QA lunch", "QA hosting"]),
    );

    // The name field is a plain Enter-to-add when both fields are filled.
    await page.locator(EXPENSE_NAME).fill("QA taxi");
    await page.locator(EXPENSE_AMOUNT).fill("7");
    await page.locator(EXPENSE_NAME).press("Enter");
    await expect(page.locator(EXPENSE_NAME)).toBeFocused();
    await expect.poll(() => inputValues(page, "input[aria-label='Expense name']")).toContain("QA taxi");

    // Quick add: one line, Enter, cursor stays for the next line.
    const quickAdd = page.getByLabel("Quick add transaction");
    await quickAdd.fill("costa 4.35");
    await quickAdd.press("Enter");
    await expect.poll(() => inputValues(page, "input[aria-label='Expense name']")).toContain("Costa");
    await expect(quickAdd).toBeFocused();
    await expect(quickAdd).toHaveValue("");
    await quickAdd.fill("salary 1200 recurring");
    await quickAdd.press("Enter");
    await expect.poll(() => inputValues(page, "input[aria-label='Income source']")).toContain("Salary");

    // Privacy mode and everything else survive a reload.
    await page.getByRole("button", { name: "Hide amounts" }).click();
    await expect(page.getByRole("button", { name: "Show amounts" })).toBeVisible();
    await page.waitForTimeout(700);
    // domcontentloaded: the app renders from localStorage immediately, and the dev
    // server's `load` event can lag under a full-suite run.
    await page.reload({ waitUntil: "domcontentloaded" });
    await openView(page, "Ledger");
    await expect.poll(() => inputValues(page, "input[aria-label='Income source']")).toEqual(expect.arrayContaining(["QA bonus", "Salary"]));
    await expect.poll(() => inputValues(page, "input[aria-label='Expense name']")).toEqual(
      expect.arrayContaining(["QA coffee", "QA lunch", "QA hosting", "QA taxi", "Costa"]),
    );
    await expect(page.getByRole("button", { name: "Show amounts" })).toBeVisible();
  });

  test("Cmd+C and Ctrl+C copy instead of opening the ledger; plain c still does", async ({ page }) => {
    await page.goto("/");
    await openView(page, "Settings");
    await page.locator("body").press("Meta+c");
    await page.locator("body").press("Control+c");
    await expect(page).toHaveURL(/\/settings$/);
    await page.locator("body").press("c");
    await expect(page).toHaveURL(/\/ledger$/);
  });

  test("hiding the Dashboard moves it to More tools, saves it in the ledger, and opens on the Ledger", async ({ page }) => {
    await page.goto("/");
    await openView(page, "Settings");
    const nav = page.locator(".sideNav");
    await page.getByRole("switch", { name: "Show Dashboard in sidebar" }).click();
    await expect(nav.getByRole("button", { name: "Dashboard", exact: true })).toHaveCount(0);
    await primaryNav(page);
    // Ledger and Settings can't be hidden.
    await expect(page.getByRole("switch", { name: "Show Ledger in sidebar" })).toHaveCount(0);
    await expect(page.getByRole("switch", { name: "Show Settings in sidebar" })).toHaveCount(0);
    await nav.getByRole("button", { name: /^More tools/ }).click();
    await expect(nav.getByRole("button", { name: "Add Dashboard to sidebar" })).toBeVisible();

    // The ledger alone remembers it (and so does the cloud, which syncs the ledger): this device's
    // copy can go.
    await page.waitForTimeout(700);
    await page.evaluate(() => localStorage.removeItem("it_nav_tools"));
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/ledger$/);
    await expect(nav.getByRole("button", { name: "Dashboard", exact: true })).toHaveCount(0);
  });

  test("right-click Hide on the page being viewed leaves one link to it, under More tools", async ({ page }) => {
    await page.goto("/");
    const nav = page.locator(".sideNav");
    await openView(page, "Accounts");
    await primaryNav(page);
    await nav.getByRole("button", { name: "Accounts", exact: true }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Hide from sidebar" }).click();
    await expect(nav.locator(".navStack").getByRole("button", { name: "Accounts", exact: true })).toHaveCount(0);
    await nav.getByRole("button", { name: /^More tools/ }).click();
    await expect(nav.getByRole("button", { name: "Add Accounts to sidebar" })).toBeVisible();
    // Still on the page, with the way back into the sidebar on show.
    await expect(page).toHaveURL(/\/accounts$/);
  });


  test("Settings opens on Appearance, with quick setup in the header and storage noted by export", async ({ page }) => {
    await page.goto("/");
    await openView(page, "Settings");
    await expect(page.getByText("Your data, imports, rules, and preferences.")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Where your data lives" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Run quick setup" })).toBeVisible();
    const panels = page.locator("section[aria-label='Settings'] .settingsPanel");
    await expect(panels.first()).toHaveClass(/appearancePanel/);
    await expect(page.locator(".dataPanel")).toContainText("Saved in this browser only");
  });

  test("long rule lists show three until asked, and a new rule is never tucked away", async ({ page }) => {
    await page.goto("/");
    await openView(page, "Settings");
    const input = page.getByLabel("Add a transfer payee");
    const rows = page.locator(".transferRulesPanel .transferRuleList li");
    const addRule = async (payee: string) => {
      await input.fill(payee);
      await input.press("Enter");
    };
    for (const payee of ["Payee One", "Payee Two", "Payee Three"]) await addRule(payee);
    await expect(rows).toHaveCount(3);
    await expect(page.locator(".transferRulesPanel").getByRole("button", { name: /^Show / })).toHaveCount(0);

    await addRule("Payee Four");
    await expect(rows).toHaveCount(3);
    await expect(rows.first()).toContainText(/payee four/i);

    const panel = page.locator(".transferRulesPanel");
    await panel.getByRole("button", { name: "Show all 4" }).click();
    await expect(rows).toHaveCount(4);
    await panel.getByRole("button", { name: "Show less" }).click();
    await expect(rows).toHaveCount(3);
  });

  test("changes currency from settings and reflects it in the ledger totals", async ({ page }) => {
    await openLedger(page);
    await expect(page.locator(".panel.income .panelHeader")).toContainText("£0");
    await openView(page, "Settings");
    await page.getByLabel("Settings currency").selectOption("USD");
    await openView(page, "Ledger");
    await expect(page.locator(".panel.income .panelHeader")).toContainText("$0");
    // The ledger saves on a debounce; give it a moment before the reload.
    await page.waitForTimeout(1000);
    await page.reload({ waitUntil: "domcontentloaded" });
    await openView(page, "Ledger");
    await expect(page.locator(".panel.income .panelHeader")).toContainText("$0");
  });

  test("groups expenses into a category, collapses it, moves rows in, and deletes it", async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), "Moving a row between categories uses a right-click menu, which needs a mouse.");
    await openLedger(page);
    await addExpense(page, "QA coffee", 45);
    await addExpense(page, "QA lunch", 18);
    await addExpense(page, "QA hosting", 12);
    await addExpense(page, "QA taxi", 7);

    await groupExpenses(page, "QA lunch", "QA coffee", "Food");
    await expect(page.getByText("2 expenses")).toBeVisible();

    await page.getByRole("button", { name: "Collapse Food category" }).click();
    await expect(page.getByRole("button", { name: "Expand Food category" })).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator('[data-expense-name="QA coffee"]')).toHaveCount(0);
    await page.getByRole("button", { name: "Expand Food category" }).click();
    await expect(page.locator('[data-expense-name="QA coffee"]')).toHaveCount(1);

    await page.locator('[data-expense-name="QA taxi"]').click({ button: "right" });
    await expect(page.getByRole("menu", { name: "Move QA taxi to category" })).toBeVisible();
    await page.getByRole("menuitem", { name: "Move to Food" }).click();
    await expect(page.getByText("3 expenses")).toBeVisible();

    await page.getByRole("button", { name: "Delete Food category" }).click();
    await expect.poll(() => inputValues(page, "input[aria-label='Category name']")).toHaveLength(0);
    await expect.poll(() => inputValues(page, "input[aria-label='Expense name']")).toEqual(
      expect.arrayContaining(["QA coffee", "QA lunch", "QA hosting", "QA taxi"]),
    );
  });

  test("reorders income by drag, keyboard and the automatic orders", async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), "HTML5 drag and drop is a pointer feature; touch devices reorder with the keyboard handles.");
    await openLedger(page);
    await addIncome(page, "Amazon refund", 12);
    await addIncome(page, "Salary", 2400);
    await addIncome(page, "Amazon refund", 30);
    await addIncome(page, "Side gig", 50);
    const sources = () => inputValues(page, "input[aria-label='Income source']");
    const amounts = () => inputValues(page, ".incomeRow input[aria-label='Income amount']");
    // A drag needs both rows on screen: the browser abandons the gesture if the page scrolls mid-drag.
    // Starting a native drag is also timing-sensitive under load, so the gesture is repeated until
    // the order actually changes.
    const showRows = (index: number) => page.locator(".incomeRow").nth(index).evaluate((row) => row.scrollIntoView({ block: "center" }));
    async function dragRow(from: number, to: number, edge: "before" | "after", expected: string[]) {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        await showRows(Math.min(from, to) + 1);
        // Let row and toast animations settle. allSettled: an animation that is cancelled
        // mid-flight (a toast replaced, a row re-rendered) rejects its `finished` promise.
        await page.evaluate(() => Promise.allSettled(document.getAnimations().map((animation) => animation.finished)));
        const target = page.locator(".incomeRow").nth(to);
        const box = await target.boundingBox();
        const y = edge === "before" ? 4 : (box?.height ?? 40) - 4;
        await page.locator(".incomeRow").nth(from).locator(".dragHandle").dragTo(target, { targetPosition: { x: 200, y } });
        try {
          await expect.poll(sources, { timeout: 1500 }).toEqual(expected);
          return;
        } catch {
          // The gesture didn't take; try again.
        }
      }
      await expect.poll(sources).toEqual(expected);
    }

    await dragRow(1, 0, "before", ["Salary", "Amazon refund", "Amazon refund", "Side gig"]);

    await page.locator(".incomeRow").nth(3).locator(".dragHandle").focus();
    await page.keyboard.press("ArrowUp");
    await expect.poll(sources).toEqual(["Salary", "Amazon refund", "Side gig", "Amazon refund"]);
    await expect(page.locator(".incomeRow").nth(2).locator(".dragHandle")).toBeFocused();

    const order = page.getByLabel("Order income by");
    await order.selectOption("amount");
    await expect.poll(amounts).toEqual(["2400", "50", "30", "12"]);
    await order.selectOption("name");
    await expect.poll(sources).toEqual(["Salary", "Side gig", "Amazon refund", "Amazon refund"]);

    // Dragging from an automatic order keeps what was on screen, applies the move, and switches to custom.
    await dragRow(1, 3, "after", ["Salary", "Amazon refund", "Amazon refund", "Side gig"]);
    await expect(order).toHaveValue("custom");
  });

  test("renaming one of several same-named transactions offers to rename them all", async ({ page }) => {
    await openLedger(page);
    await addExpense(page, "Coffee", 3);
    await addExpense(page, "Coffee", 4);
    await addExpense(page, "Lunch", 9);
    const expenseNames = () => inputValues(page, "input[aria-label='Expense name']");

    const first = page.locator("input[aria-label='Expense name']").first();
    await first.fill("Costa");
    await first.press("Enter");
    const prompt = page.getByRole("dialog", { name: "Rename every “Coffee”?" });
    await expect(prompt).toContainText("1 other expense across 1 month is also called “Coffee”.");
    await prompt.getByRole("button", { name: /Just this one/ }).click();
    await expect(prompt).toHaveCount(0);
    await expect.poll(expenseNames).toEqual(expect.arrayContaining(["Costa", "Coffee", "Lunch"]));

    const second = page.locator("input[aria-label='Expense name']").nth(1);
    await expect(second).toHaveValue("Coffee");
    await second.fill("Costa");
    await second.blur();
    // Only one other "Coffee" existed and it was renamed by hand, so nothing else to offer.
    await expect(page.getByRole("dialog", { name: /Rename every/ })).toHaveCount(0);

    await page.locator("input[aria-label='Expense name']").first().fill("Costa Coffee");
    await page.locator("input[aria-label='Expense name']").first().press("Enter");
    const again = page.getByRole("dialog", { name: "Rename every “Costa”?" });
    await again.getByRole("button", { name: /Rename all to “Costa Coffee”/ }).click();
    await expect.poll(expenseNames).toEqual(expect.arrayContaining(["Costa Coffee", "Costa Coffee", "Lunch"]));

    await openView(page, "Settings");
    await expect(page.getByRole("button", { name: "Remove rename rule Costa" })).toBeVisible();
  });

  test("the rename-all prompt cannot be confirmed by the Enter keystroke that opened it", async ({ page }) => {
    // Regression: the prompt used to focus its "Rename all" button the instant it mounted — during
    // the keydown of the Enter that committed the rename. Chromium then delivered that same
    // keystroke's keypress to the button and clicked it, so every "Coffee" was renamed before
    // anyone saw the prompt. The dialog itself must hold focus, and Enter on it must do nothing.
    await openLedger(page);
    await addExpense(page, "Coffee", 3);
    await addExpense(page, "Coffee", 4);
    const expenseNames = () => inputValues(page, "input[aria-label='Expense name']");

    const first = page.locator("input[aria-label='Expense name']").first();
    await first.fill("Costa");
    await first.press("Enter");
    const prompt = page.getByRole("dialog", { name: "Rename every “Coffee”?" });
    await expect(prompt).toBeVisible();
    // Focus sits on the dialog, never on one of its buttons.
    await expect(prompt).toBeFocused();
    await expect(prompt.getByRole("button", { name: /Rename all/ })).not.toBeFocused();

    // A further Enter — the tail of the same keystroke, or a nervous extra press — changes nothing:
    // the prompt stays open and the other Coffee is untouched.
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    await expect(prompt).toBeVisible();
    expect(await expenseNames()).toEqual(expect.arrayContaining(["Costa", "Coffee"]));
    expect((await expenseNames()).filter((name) => name === "Coffee")).toHaveLength(1);

    // The buttons are still reachable by keyboard, and Escape still dismisses.
    await page.keyboard.press("Tab");
    await expect(prompt.getByRole("button", { name: /Rename all/ })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(prompt).toHaveCount(0);
    expect((await expenseNames()).filter((name) => name === "Coffee")).toHaveLength(1);
  });

  test("sorts category sections by total and category items by amount", async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), "Uses the right-click category menu, which needs a mouse.");
    await openLedger(page);
    await addExpense(page, "Food low", 10);
    await addExpense(page, "Food high", 90);
    await addExpense(page, "Home rent", 300);
    await addExpense(page, "Home bills", 80);
    await addExpense(page, "Food snack", 120);

    await groupExpenses(page, "Food low", "Food high", "Food");
    await expect.poll(() => inputValues(page, "input[aria-label='Expense name']")).toEqual([
      "Food high",
      "Food low",
      "Home rent",
      "Home bills",
      "Food snack",
    ]);

    await groupExpenses(page, "Home bills", "Home rent", "Home");
    await expect.poll(() => inputValues(page, "input[aria-label='Category name']")).toEqual(["Home", "Food"]);
    await expect.poll(() => inputValues(page, "input[aria-label='Expense name']")).toEqual([
      "Home rent",
      "Home bills",
      "Food high",
      "Food low",
      "Food snack",
    ]);

    await page.locator('[data-expense-name="Food snack"]').click({ button: "right" });
    await page.getByRole("menuitem", { name: "Move to Food" }).click();
    await expect.poll(() => inputValues(page, "input[aria-label='Category name']")).toEqual(["Home", "Food"]);
    await expect.poll(() => inputValues(page, "input[aria-label='Expense name']")).toEqual([
      "Home rent",
      "Home bills",
      "Food snack",
      "Food high",
      "Food low",
    ]);
  });

  test("reviews CSV transactions, imports selected rows, and undoes the import", async ({ page }) => {
    await openLedger(page);
    const csvYearMonth = await page.evaluate(() => ({
      year: new Date().getFullYear(),
      month: String(new Date().getMonth() + 1).padStart(2, "0"),
    }));

    await uploadCsv(
      page,
      [
        "Date,Description,Debit,Credit",
        `21/${csvYearMonth.month}/${csvYearMonth.year},Tesco Express,23.50,`,
        `22/${csvYearMonth.month}/${csvYearMonth.year},Pret A Manger,8.40,`,
        `23/${csvYearMonth.month}/${csvYearMonth.year},ACME Payroll,,2500.00`,
        `24/${csvYearMonth.month}/${csvYearMonth.year},Transfer to savings,200.00,`,
      ].join("\r\n"),
    );

    const dialog = page.getByRole("dialog", { name: "bank.csv" });
    await expect(dialog).toBeVisible();
    await expect(page.getByLabel("Import Tesco Express")).toBeChecked();
    await expect(page.getByLabel("Import Transfer to savings")).not.toBeChecked();
    await page.getByLabel("Category for Pret A Manger").fill("Work lunch");
    await dialog.getByRole("button", { name: /^Import \d/ }).click();

    await expect(dialog).toHaveCount(0);
    await expect.poll(() => inputValues(page, "input[aria-label='Income source']")).toContain("ACME Payroll");
    await expect.poll(() => inputValues(page, "input[aria-label='Expense name']")).toEqual(
      expect.arrayContaining(["Tesco Express", "Pret A Manger"]),
    );
    await expect.poll(() => inputValues(page, "input[aria-label='Category name']")).toEqual(expect.arrayContaining(["Food", "Work lunch"]));

    await tap(page.getByRole("button", { name: "Undo import" }));
    await expect.poll(() => inputValues(page, "input[aria-label='Income source']")).not.toContain("ACME Payroll");
    await expect.poll(() => inputValues(page, "input[aria-label='Expense name']")).not.toContain("Tesco Express");
  });

  test("adds a credit card account and shows it on the dashboard outlook", async ({ page }) => {
    await useFullDashboard(page);
    await page.goto("/");
    await addDebtAccount(page, { name: "Visa Classic", balance: 1200, limit: 3000, apr: 19.9, promoMonths: 12, payment: 75, dueDay: 12 });

    await expect(page.getByLabel("Promo months for Visa Classic")).toHaveValue("12");
    await expect(page.getByLabel("Monthly payment for Visa Classic")).toHaveValue("75");
    await expect(page.getByText(/40% used/)).toBeVisible();

    await openView(page, "Ledger");
    await expect(page.getByText("Start with income")).toBeVisible();

    await openView(page, "Dashboard");
    const outlook = page.locator('[data-widget-id="net-worth"]');
    await expect(outlook.getByRole("heading", { name: "Net worth outlook" })).toBeVisible();
    const horizon = outlook.getByRole("tablist", { name: "Net worth horizon" });
    await horizon.getByRole("button", { name: "5 years" }).click();
    await expect(horizon.getByRole("button", { name: "5 years" })).toHaveClass(/selected/);
    await horizon.getByRole("button", { name: "2 years" }).click();
    await expect(horizon.getByRole("button", { name: "2 years" })).toHaveClass(/selected/);
    // The card's balance shows in Credit & debt; the old "Accounts and imports" card is gone.
    await expect(page.locator('[data-widget-id="accounts-imports"]')).toHaveCount(0);
    await expect(page.locator('[data-widget-id="debt-overview"]').getByText("£1,200").first()).toBeVisible();
  });

  test("loans stay out of card utilization and 0% months count down as time passes", async ({ page }) => {
    await page.clock.install({ time: new Date(2026, 9, 10) });
    await page.goto("/");
    await addDebtAccount(page, { name: "Visa Classic", balance: 1200, limit: 3000, apr: 19.9, promoMonths: 12, payment: 75, dueDay: 12 });

    const editor = await openAddAccount(page);
    await editor.getByLabel("Account kind").selectOption("debt");
    await editor.getByLabel("Account type").selectOption("loan");
    // A loan has no limit to use up, so the editor does not ask for one.
    await expect(editor.getByLabel("Credit limit")).toHaveCount(0);
    await editor.getByLabel("Account name").fill("Car loan");
    await editor.getByLabel("Current balance").fill("8000");
    await editor.getByLabel("Interest rate (APR) %").fill("6.9");
    await editor.getByLabel("Monthly payment").fill("250");
    await editor.getByLabel("Payment due day").fill("5");
    await editor.getByRole("button", { name: "Add account" }).click();
    await expect(page.getByLabel("Balance for Car loan")).toHaveValue("8000");
    await expect(page.getByLabel("Credit limit for Car loan")).toHaveCount(0);

    // Only the card counts: 1,200 / 3,000 = 40%, however large the loan is.
    await expect(page.locator(".summaryStrip").getByText("40%")).toBeVisible();
    await expect(page.getByText(/0% until October 2027/)).toBeVisible();
    await expect(page.getByText(/pay £100\/mo to clear it before then/)).toBeVisible();

    // Two months later the same card shows 10 months left without any edits. Nothing was recorded
    // as paid, so nothing is assumed: £1,200 over the 10 months left.
    await page.clock.runFor(2000); // let the debounced save land before reloading
    await page.clock.setSystemTime(new Date(2026, 11, 10));
    await page.reload();
    await openView(page, "Accounts");
    await expect(page.getByLabel("Promo months for Visa Classic")).toHaveValue("10");
    await expect(page.getByText(/pay £120\/mo to clear it before then/)).toBeVisible();
    await expect(page.locator(".summaryStrip").getByText("40%")).toBeVisible();

    // The ledger asks about the payments past their date. Marking them paid takes October's and
    // November's £75 off the card: £1,050 / 10.
    await openView(page, "Ledger");
    await page.getByRole("article", { name: "Planned payments past their date" }).getByRole("button", { name: "Mark all paid" }).click();
    await openView(page, "Accounts");
    await expect(page.getByText(/pay £105\/mo to clear it before then/)).toBeVisible();
    // The end date stays put while the count falls.
    await expect(page.getByText(/0% until October 2027/)).toBeVisible();
    await expect(page.getByLabel("Credit limit for Car loan")).toHaveCount(0);
    await expect(page.locator(".summaryStrip").getByText("35%")).toBeVisible();
  });

  test("debt payments appear in the ledger and a statement import replaces them without duplicates", async ({ page }) => {
    await page.clock.install({ time: new Date(2026, 9, 10) });
    await page.goto("/");
    await addDebtAccount(page, { name: "HSBC credit card", balance: 1200, limit: 3000, apr: 22.9, promoMonths: 0, payment: 100, dueDay: 12 });
    const editor = await openAddAccount(page);
    await editor.getByLabel("Account kind").selectOption("debt");
    await editor.getByLabel("Account type").selectOption("loan");
    await editor.getByLabel("Account name").fill("Car loan");
    await editor.getByLabel("Current balance").fill("8000");
    await editor.getByLabel("Interest rate (APR) %").fill("6.9");
    await editor.getByLabel("Monthly payment").fill("500");
    await editor.getByLabel("Payment due day").fill("5");
    await editor.getByRole("button", { name: "Add account" }).click();
    await expect(page.getByLabel("Balance for Car loan")).toHaveValue("8000");

    // Both reminders are offered from the accounts themselves.
    await expect(page.getByRole("link", { name: "Add Car loan to Google Calendar" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Add HSBC credit card to Google Calendar" })).toBeVisible();

    await openView(page, "Ledger");
    await expect.poll(() => inputValues(page, "input[aria-label='Expense name']")).toEqual(
      expect.arrayContaining(["HSBC credit card payment", "Car loan payment"]),
    );
    await expect(page.locator(".planButton")).toHaveCount(2);

    await uploadCsv(
      page,
      [
        "Date,Description,Debit,Credit",
        "05/10/2026,BLACK HORSE FINANCE,500.00,",
        "13/10/2026,223231 HSBCBANKPLC,101.34,",
        "14/10/2026,Tesco Express,40.00,",
      ].join("\r\n"),
    );
    const dialog = page.getByRole("dialog", { name: "bank.csv" });
    await expect(dialog.getByText(/Your Car loan payment/)).toBeVisible();
    // Name, amount and due date all agree, so the card payment is confident enough to skip review.
    await dialog.getByRole("button", { name: /matched your rules/ }).click();
    await expect(dialog.getByText(/Your HSBC credit card payment/)).toBeVisible();
    await dialog.getByRole("button", { name: /^Import \d/ }).click();
    await expect(dialog).toHaveCount(0);

    // The planned rows gave way to the real payments: no doubles, and the card shows what was paid.
    await expect(page.locator(".planButton")).toHaveCount(0);
    const names = await inputValues(page, "input[aria-label='Expense name']");
    expect(names).not.toContain("Car loan payment");
    expect(names).not.toContain("HSBC credit card payment");
    expect(names.length).toBe(3);
    await expect(page.getByLabel("Counts as a payment towards HSBC credit card")).toHaveCount(1);
    await expect(page.getByLabel("Counts as a payment towards Car loan")).toHaveCount(1);

    // Next month: the planned rows are back at the planned amounts, and the same bank text now
    // links by the rule the first import learned, even for a much bigger card payment.
    await page.clock.runFor(2000);
    await page.clock.setSystemTime(new Date(2026, 10, 10));
    await page.reload();
    await openView(page, "Ledger");
    await expect(page.locator(".planButton")).toHaveCount(2);
    await uploadCsv(page, ["Date,Description,Debit,Credit", "12/11/2026,223231 HSBCBANKPLC,250.00,"].join("\r\n"));
    await page.getByRole("dialog", { name: "bank.csv" }).getByRole("button", { name: /^Import \d/ }).click();
    await expect(page.locator(".planButton")).toHaveCount(1);
    await expect.poll(() => inputValues(page, "input[aria-label='Expense name']")).toContain("Car loan payment");
    await expect.poll(async () => (await inputValues(page, "input[aria-label='Expense name']")).length).toBe(2);
  });

  test("goals follow their savings account and only share money not already going into accounts", async ({ page }) => {
    await page.clock.install({ time: new Date(2026, 9, 10) });
    await openLedger(page);
    await addIncome(page, "Salary", 2000);

    await openView(page, "Accounts");
    const editor = await openAddAccount(page);
    await editor.getByLabel("Account kind").selectOption("savings");
    await editor.getByLabel("Account name").fill("Vanguard ISA");
    await editor.getByLabel("Current balance").fill("4000");
    await editor.getByLabel("Monthly contribution").fill("300");
    await editor.getByRole("button", { name: "Add account" }).click();
    await expect(page.getByLabel("Balance for Vanguard ISA")).toHaveValue("4000");

    await openView(page, "Goals");
    // £2,000 surplus, but £300 of it already goes into the ISA every month.
    await expect(page.getByLabel("Monthly surplus for goals")).toHaveValue("1700");
    await expect(page.getByText(/after £300\/mo already going into your accounts/)).toBeVisible();

    await page.getByRole("button", { name: "New goal" }).click();
    await page.getByLabel("Goal name").fill("House deposit");
    await page.getByLabel(/^Target/).fill("10000");
    await page.getByLabel("Saved in").selectOption({ label: "Vanguard ISA · £4,000" });
    // The saved amount now follows the account instead of a typed number.
    await expect(page.getByLabel(/^Already saved/)).toHaveValue("4000");
    await expect(page.getByLabel(/^Already saved/)).toHaveAttribute("readonly", "");
    await expect(page.locator(".goalCardStat").filter({ hasText: "From account" })).toContainText("£300/mo");
    // The ISA money now funds the goal, so it no longer counts as "going elsewhere".
    await expect(page.getByText(/already going into your accounts/)).toHaveCount(0);

    // Changing the balance on Accounts updates the goal.
    await openView(page, "Accounts");
    await page.getByLabel("Balance for Vanguard ISA").fill("4500");
    await openView(page, "Goals");
    await expect(page.locator(".goalCardStat").filter({ hasText: "Saved" }).first()).toContainText("£4,500");

    // A transfer row in the ledger is linked to the ISA rather than counted on top of it.
    await openView(page, "Ledger");
    await addExpense(page, "Transfer to Vanguard ISA", 300);
    await expect(page.getByLabel("Counts as money into Vanguard ISA")).toHaveCount(1);
    await openView(page, "Goals");
    await expect(page.getByLabel("Monthly surplus for goals")).toHaveValue("1700");
  });

  test("every transaction belongs to an account and moves its balance", async ({ page }) => {
    await page.clock.install({ time: new Date(2026, 9, 10) });
    await page.goto("/");
    await openView(page, "Accounts");
    const editor = await openAddAccount(page);
    await editor.getByLabel("Account kind").selectOption("cash");
    await editor.getByLabel("Account name").fill("Monzo");
    await editor.getByLabel("Current balance").fill("1000");
    await editor.getByRole("button", { name: "Add account" }).click();
    await expect(page.getByLabel("Balance for Monzo")).toHaveValue("1000");
    await openAddAccount(page);
    await editor.getByLabel("Account kind").selectOption("debt");
    await editor.getByLabel("Account name").fill("Amex");
    await editor.getByLabel("Current balance").fill("0");
    await editor.getByLabel("Credit limit").fill("3000");
    await editor.getByRole("button", { name: "Add account" }).click();
    await expect(page.getByLabel("Balance for Amex")).toHaveValue("0");

    await openView(page, "Ledger");
    const panel = page.locator(".ledgerAccountsPanel");
    await addExpense(page, "Tesco", 40);
    // New spending goes to the default account, and its balance moves straight away.
    await expect(page.getByRole("button", { name: "Tesco is in Monzo. Move to the next account" })).toBeVisible();
    await expect(panel.getByRole("button", { name: /^Monzo/ })).toContainText("£960");

    // Clicking the dot moves it (and its money) to the card, with a short toast naming the account.
    await tap(page.getByRole("button", { name: "Tesco is in Monzo. Move to the next account" }));
    await expect(page.locator(".accountToast")).toHaveText("Amex");
    await expect(page.locator(".accountToast")).toHaveCount(0, { timeout: 3000 });
    await expect(panel.getByRole("button", { name: /^Monzo/ })).toContainText("£1,000");
    await expect(panel.getByRole("button", { name: /^Amex/ })).toContainText("£40");

    // Statement rows all go to the account picked for the file. (Rows dated before a balance was
    // typed are already in it, so only ones from today on move it.)
    await uploadCsv(page, ["Date,Description,Debit,Credit", "10/10/2026,Pret A Manger,10.00,"].join("\r\n"));
    const dialog = page.getByRole("dialog", { name: "bank.csv" });
    await dialog.getByLabel("Account these transactions belong to").selectOption({ label: "Amex" });
    await dialog.getByRole("button", { name: /^Import \d/ }).click();
    await expect(panel.getByRole("button", { name: /^Amex/ })).toContainText("£50");

    // Category groups no longer carry a colour dot of their own.
    await expect(page.locator(".expenseGroupHeader .swatch")).toHaveCount(0);

    // Balances are read-only here: clicking one offers the Accounts page.
    await panel.getByRole("button", { name: /^Monzo/ }).click();
    await panel.getByRole("dialog", { name: "Go to accounts page?" }).getByRole("button", { name: "Go" }).click();
    await expect(page.getByLabel("Balance for Monzo")).toHaveValue("1000");
    await expect(page.getByLabel("Balance for Amex")).toHaveValue("50");
  });

  test("explains health score, flags and dismisses anomalies, and switches insight charts", async ({ page }) => {
    await useFullDashboard(page);
    test.slow();
    await openLedger(page);
    await addIncome(page, "Salary", 2000);
    await addExpense(page, "Rent", 1700);
    await addExpense(page, "Food", 600);
    await addDebtAccount(page, { name: "Everyday Visa", balance: 2850, limit: 3000, apr: 24.9, promoMonths: 0, payment: 50, dueDay: 18 });

    await openView(page, "Dashboard");
    await expect(page.getByRole("heading", { name: "Health score" })).toBeVisible();
    await expect(page.getByText("Estimated credit score")).toBeVisible();
    await page.getByLabel("How health score is calculated").hover();
    await expect(page.getByText("Calculated from income cover")).toBeVisible();

    const charts = page.getByRole("group", { name: "Insight chart" });
    await charts.getByRole("button", { name: "Cash flow volatility" }).click();
    await expect(charts.getByRole("button", { name: "Cash flow volatility" })).toHaveAttribute("aria-pressed", "true");
    await charts.getByRole("button", { name: "Net worth outlook" }).click();
    await expect(charts.getByRole("button", { name: "Net worth outlook" })).toHaveAttribute("aria-pressed", "true");
    const horizon = page.locator('[data-widget-id="chart"]').getByRole("tablist", { name: "Net worth horizon" });
    await horizon.getByRole("button", { name: "5 years" }).click();
    await expect(horizon.getByRole("button", { name: "5 years" })).toHaveClass(/selected/);
    await charts.getByRole("button", { name: "Monthly cash flow" }).click();
    await expect(charts.getByRole("button", { name: "Monthly cash flow" })).toHaveAttribute("aria-pressed", "true");

    // The money flow has two looks; the choice is kept with the ledger.
    const flow = page.locator('[data-widget-id="cash-flow"]');
    const looks = flow.getByRole("radiogroup", { name: "Money flow look" });
    await expect(looks.getByRole("radio", { name: "Waterfall" })).toHaveAttribute("aria-checked", "true");
    await looks.getByRole("radio", { name: "Particle stream" }).click();
    await expect(looks.getByRole("radio", { name: "Particle stream" })).toHaveAttribute("aria-checked", "true");
    await openView(page, "Ledger");
    await openView(page, "Dashboard");
    await expect(looks.getByRole("radio", { name: "Particle stream" })).toHaveAttribute("aria-checked", "true");

    const anomalies = page.locator('[data-widget-id="anomalies"]');
    await expect(anomalies.getByText("Outflow is higher than income")).toBeVisible();
    await expect(anomalies.getByText("Card utilisation over 90%")).toBeVisible();
    await expect(anomalies.getByText("Overall credit utilisation over 80%")).toBeVisible();
    await anomalies.getByLabel("Card utilisation over 90% context").hover();
    await expect(page.getByText("Very high utilisation can drag down")).toBeVisible();

    // A flag can be dismissed, and brought back.
    await anomalies.getByRole("button", { name: "Dismiss Card utilisation over 90%" }).click();
    await expect(anomalies.getByText("Card utilisation over 90%")).toHaveCount(0);
    await anomalies.getByRole("button", { name: "Show 1 dismissed flag" }).click();
    await expect(anomalies.getByText("Card utilisation over 90%")).toBeVisible();
  });
});
