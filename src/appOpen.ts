// What the `app_opened` analytics event says about a visit, kept coarse on purpose.
//
// The app had no "someone opened it" event, so retention and "which pages get used"
// could not be measured at all. This records only how long it has been since this
// browser last opened the app, as a bucket, and the day of that open (a calendar date,
// no time) so the next visit can work out its own bucket. Nothing about the person's
// money is involved.

export const LAST_OPEN_KEY = "it_last_open";

export type OpenGap = "first" | "same_day" | "1-6d" | "7-29d" | "30d+";

function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDay(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Whole calendar days between the last open and now, bucketed.
export function openGap(lastOpen: string | null, now: Date): OpenGap {
  const last = parseDay(lastOpen);
  if (!last) return "first";
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today.getTime() - last.getTime()) / 86_400_000);
  if (days <= 0) return "same_day";
  if (days < 7) return "1-6d";
  if (days < 30) return "7-29d";
  return "30d+";
}

// Reads the previous open, records today's, and returns the gap bucket.
// Storage failures just mean every open looks like a first one.
export function recordAppOpen(now: Date = new Date()): OpenGap {
  let previous: string | null = null;
  try {
    previous = localStorage.getItem(LAST_OPEN_KEY);
  } catch {
    previous = null;
  }
  const gap = openGap(previous, now);
  try {
    localStorage.setItem(LAST_OPEN_KEY, dayKey(now));
  } catch {
    // Unavailable storage: nothing to remember.
  }
  return gap;
}
