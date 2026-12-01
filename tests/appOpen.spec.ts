import { expect, test } from "@playwright/test";
import { openGap } from "../src/appOpen";

// app_opened carries only a coarse "days since this browser last opened the app" bucket.
test.describe("app open gap", () => {
  const now = new Date(2026, 11, 1, 9, 30); // 1 December 2026, morning

  test("no previous open, or an unreadable one, is a first open", () => {
    expect(openGap(null, now)).toBe("first");
    expect(openGap("", now)).toBe("first");
    expect(openGap("not-a-date", now)).toBe("first");
    expect(openGap("2026-12-01T09:00:00Z", now)).toBe("first");
  });

  test("buckets whole calendar days, not hours", () => {
    expect(openGap("2026-12-01", now)).toBe("same_day");
    // Late last night is still yesterday.
    expect(openGap("2026-11-30", now)).toBe("1-6d");
    expect(openGap("2026-11-25", now)).toBe("1-6d");
    expect(openGap("2026-11-24", now)).toBe("7-29d");
    expect(openGap("2026-11-02", now)).toBe("7-29d");
    expect(openGap("2026-11-01", now)).toBe("30d+");
    expect(openGap("2025-06-01", now)).toBe("30d+");
  });

  test("a stored date in the future (clock changed) counts as the same day", () => {
    expect(openGap("2026-12-05", now)).toBe("same_day");
  });

  test("crosses month and year ends", () => {
    expect(openGap("2026-12-31", new Date(2027, 0, 1))).toBe("1-6d");
    expect(openGap("2026-02-28", new Date(2026, 2, 1))).toBe("1-6d");
  });
});
