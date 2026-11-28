import { expect, test } from "@playwright/test";
import { buildReminderIcs, googleCalendarReminderUrl, nextReminderDate, shouldShowNewMonthNudge, statementMonthDue, statementNotificationDue } from "../src/retention";

// Reminder dates are calendar days in the user's own time zone, so they are read
// back with local getters: toISOString() would shift a local midnight to the
// previous day anywhere east of UTC (a British summer included).
const localDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

test.describe("Monthly reminder", () => {
  test("picks the next occurrence of the chosen day", () => {
    const today = new Date(2026, 8, 9); // 9 September 2026
    expect(localDate(nextReminderDate(2, today))).toBe("2026-10-02");
    expect(localDate(nextReminderDate(15, today))).toBe("2026-09-15");
    // Days past the 28th are clamped so every month has the date.
    expect(nextReminderDate(31, today).getDate()).toBe(28);
  });

  test("builds a valid repeating all-day ICS event", () => {
    const ics = buildReminderIcs({ dayOfMonth: 2, bankSlug: "monzo-csv", today: new Date(2026, 8, 9, 10, 30), uid: "test" });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("RRULE:FREQ=MONTHLY;BYMONTHDAY=2");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261002");
    expect(ics).toContain("DTEND;VALUE=DATE:20261003");
    // The creation stamp is the same instant in UTC whatever the local zone.
    expect(ics).toContain(`DTSTAMP:${new Date(2026, 8, 9, 10, 30).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z")}`);
    expect(ics).toContain("UID:test@theincometracker.com");
    expect(ics).toContain("SUMMARY:Import last month's Monzo statement into The Income Tracker");
    // The bank guide link survives escaping and folding.
    expect(ics.replace(/\r\n /g, "")).toContain("https://www.theincometracker.com/import/monzo-csv.html");
    // Every line is folded to 75 octets or fewer.
    for (const line of ics.split("\r\n")) expect(line.length).toBeLessThanOrEqual(75);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  test("builds a Google Calendar template link with the recurrence", () => {
    const url = new URL(googleCalendarReminderUrl({ dayOfMonth: 5, bankSlug: "", today: new Date(2026, 8, 9) }));
    expect(url.hostname).toBe("calendar.google.com");
    expect(url.searchParams.get("recur")).toBe("RRULE:FREQ=MONTHLY;BYMONTHDAY=5");
    expect(url.searchParams.get("dates")).toBe("20261005/20261006");
    expect(url.searchParams.get("details")).toContain("https://www.theincometracker.com/import/");
  });
});

test.describe("New-month nudge", () => {
  const base = { today: new Date(2026, 8, 9), previousMonthHasImports: false, hasImportedBefore: true, hasBank: false, dismissedMonth: null };

  test("shows once last month is importable and nothing has been imported", () => {
    expect(shouldShowNewMonthNudge(base)).toBe(true);
  });

  test("stays quiet on the 1st, after an import, for manual-only users, and once dismissed", () => {
    expect(shouldShowNewMonthNudge({ ...base, today: new Date(2026, 8, 1) })).toBe(false);
    expect(shouldShowNewMonthNudge({ ...base, previousMonthHasImports: true })).toBe(false);
    expect(shouldShowNewMonthNudge({ ...base, hasImportedBefore: false })).toBe(false);
    expect(shouldShowNewMonthNudge({ ...base, hasImportedBefore: false, hasBank: true })).toBe(true);
    expect(shouldShowNewMonthNudge({ ...base, dismissedMonth: "2026-09" })).toBe(false);
    expect(shouldShowNewMonthNudge({ ...base, dismissedMonth: "2026-08" })).toBe(true);
  });
});

test.describe("Month-end statement notification", () => {
  const iso = (date: Date) => date.toISOString();

  test("opens on a month's last day and stays open to the 10th", () => {
    expect(statementMonthDue(new Date(2026, 10, 30, 18))?.monthKey).toBe("2026-11"); // 30 Nov
    expect(statementMonthDue(new Date(2026, 11, 1, 9))?.monthKey).toBe("2026-11");
    expect(statementMonthDue(new Date(2026, 11, 10, 9))?.monthKey).toBe("2026-11");
    expect(statementMonthDue(new Date(2026, 11, 11, 9))).toBeNull();
    expect(statementMonthDue(new Date(2026, 10, 29, 9))).toBeNull();
    // February and January roll over correctly.
    expect(statementMonthDue(new Date(2027, 1, 28, 9))?.monthKey).toBe("2027-02");
    expect(statementMonthDue(new Date(2027, 0, 3, 9))?.monthKey).toBe("2026-12");
  });

  test("fires once per month, only for importers, and not once the month is imported", () => {
    const today = new Date(2026, 11, 2, 9); // 2 Dec
    const midNovember = iso(new Date(2026, 10, 15, 12));
    expect(statementNotificationDue({ today, importDates: [], lastNotifiedMonth: null })).toBeNull();
    expect(statementNotificationDue({ today, importDates: [midNovember], lastNotifiedMonth: null })).toBe("2026-11");
    expect(statementNotificationDue({ today, importDates: [midNovember], lastNotifiedMonth: "2026-11" })).toBeNull();
    // An import on or after 30 Nov covers November.
    expect(statementNotificationDue({ today, importDates: [midNovember, iso(new Date(2026, 11, 1, 20))], lastNotifiedMonth: null })).toBeNull();
    expect(statementNotificationDue({ today, importDates: [iso(new Date(2026, 10, 30, 8))], lastNotifiedMonth: null })).toBeNull();
  });
});
