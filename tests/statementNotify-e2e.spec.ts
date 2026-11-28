import { expect, test } from "@playwright/test";
import { primaryNav } from "./helpers/shell";

// The month-end statement reminder: offered after the first import, then a browser notification
// once the month has ended without a fresh statement.

test("offers the month-end reminder after the first import and notifies when the month ends", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("hasSeenLanding", "1");
    localStorage.setItem("onboardingComplete", "1");
    localStorage.setItem("tutorialSeenPages", JSON.stringify(["ledger", "dashboard", "accounts", "goals", "settings"]));
    // Record notifications instead of showing them; permission is granted on request.
    const shown: string[] = [];
    (window as unknown as { __shown: string[] }).__shown = shown;
    class FakeNotification {
      static permission: NotificationPermission = "default";
      static requestPermission() {
        FakeNotification.permission = "granted";
        return Promise.resolve("granted" as NotificationPermission);
      }
      onclick: (() => void) | null = null;
      constructor(title: string) {
        shown.push(title);
      }
      close() {}
    }
    (window as unknown as { Notification: unknown }).Notification = FakeNotification;
  });
  await page.clock.install({ time: new Date(2026, 10, 10, 9) });
  await page.goto("/");
  await (await primaryNav(page)).getByRole("button", { name: "Ledger", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Ledger", exact: true })).toBeVisible({ timeout: 10_000 });

  // No offer before anything has been imported.
  const card = page.getByRole("article", { name: "Month-end reminder" });
  await expect(card).toHaveCount(0);

  await page.getByLabel("Import a bank statement file").setInputFiles({
    name: "bank.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(["Date,Description,Debit,Credit", "03/11/2026,TESCO STORES 3412,23.50,"].join("\r\n")),
  });
  const dialog = page.getByRole("dialog", { name: "bank.csv" });
  await dialog.getByRole("button", { name: /^Import \d/ }).click();
  await expect(dialog).toHaveCount(0);

  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Turn on reminders" }).click();
  await expect(card).toHaveCount(0);

  // Mid-month: nothing yet.
  const shown = () => page.evaluate(() => (window as unknown as { __shown: string[] }).__shown);
  expect(await shown()).toEqual([]);

  // The month ends; coming back to the tab shows the reminder, once.
  await page.clock.setSystemTime(new Date(2026, 11, 1, 9));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect.poll(shown).toEqual(["Time to import November"]);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForTimeout(200);
  expect(await shown()).toEqual(["Time to import November"]);

  // Settings shows the switch on.
  await (await primaryNav(page)).getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("switch", { name: "Month-end browser notification" })).toHaveAttribute("aria-checked", "true");
});
