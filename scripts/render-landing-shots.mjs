// Renders the homepage's product screenshots from the real app, on its built-in sample ledger.
//
//   npm run dev                       (in another terminal, port 5173)
//   node scripts/render-landing-shots.mjs
//
// Writes public/landing/<region>-<theme>-<shot>.webp. Every image on the homepage is a capture of
// the app as it actually renders on the untouched sample, never a drawn mock.
//
// Needs Python 3 with Pillow for the WebP encode.

import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(root, "public/landing");
const tmp = resolve(tmpdir(), "landing-shots");
const BASE = process.env.SHOTS_BASE ?? "http://127.0.0.1:5173";

const REGIONS = {
  gb: { sample: "uk", tz: "Europe/London", locale: "en-GB", },
  us: { sample: "us", tz: "America/New_York", locale: "en-US", },
};

async function prepare(page, region) {
  await page.goto(`${BASE}/dashboard?sample=${region.sample}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);

}

async function shot(page, view, file, opts = {}) {
  await page.goto(`${BASE}/${view}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1400);
  // Nothing transient in a product shot: toasts and the sync nudge come and go.
  await page.addStyleTag({ content: ".toast,[class*='toast'],[role='status'].toast{display:none!important}" });
  if (opts.scrollTo) {
    await page.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: "start" }), opts.scrollTo);
    await page.waitForTimeout(600);
  }
  await page.screenshot({ path: file, clip: opts.clip });
}

function encode(png, webp, width) {
  execFileSync("python3", ["-c", `
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGB")
w = int(sys.argv[3])
if im.width > w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
im.save(sys.argv[2], "WEBP", quality=82, method=6)
`, png, webp, String(width)]);
}

await rm(tmp, { recursive: true, force: true });
await mkdir(tmp, { recursive: true });
await mkdir(out, { recursive: true });
// Sandboxes without the exact build Playwright wants can point at another Chromium.
const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
try {
  for (const [key, region] of Object.entries(REGIONS)) {
    for (const theme of ["light", "dark"]) {
      const flags = () => {
        localStorage.setItem("hasSeenLanding", "1");
        localStorage.setItem("onboardingComplete", "1");
        localStorage.setItem("gettingStartedDismissed", "1");
      };
      const desk = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: theme, timezoneId: region.tz, locale: region.locale });
      await desk.addInitScript(flags);
      const page = await desk.newPage();
      await prepare(page, region);
      const name = (s) => `${key}-${theme}-${s}`;
      await shot(page, "ledger", `${tmp}/${name("ledger")}.png`);
      await shot(page, "dashboard", `${tmp}/${name("dashboard")}.png`);
      await shot(page, "subscriptions", `${tmp}/${name("subscriptions")}.png`);
      await shot(page, "allocate", `${tmp}/${name("allocate")}.png`);
      // The phone shares the same stored ledger (same origin, same profile is not shared across
      // contexts, so prepare it again).
      const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: theme, timezoneId: region.tz, locale: region.locale });
      await phone.addInitScript(flags);
      const p2 = await phone.newPage();
      await prepare(p2, region);
      await shot(p2, "subscriptions", `${tmp}/${name("phone")}.png`);
      await phone.close();
      await desk.close();
      for (const s of ["ledger", "dashboard", "subscriptions", "allocate"]) encode(`${tmp}/${name(s)}.png`, `${out}/${name(s)}.webp`, 2000);
      encode(`${tmp}/${name("phone")}.png`, `${out}/${name("phone")}.webp`, 780);
      console.log(`rendered ${key} ${theme}`);
    }
  }
} finally {
  await browser.close();
}
