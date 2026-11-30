// Pure helpers for the web context every analytics event carries. Kept apart from
// analytics.ts (which reads Vite's env) so tests can import them directly.

export function uuidv7(now = Date.now()): string {
  const time = now.toString(16).padStart(12, "0");
  const rand = new Uint8Array(10);
  crypto.getRandomValues(rand);
  rand[0] = (rand[0] & 0x0f) | 0x70; // version 7
  rand[2] = (rand[2] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = Array.from(rand, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${time.slice(0, 8)}-${time.slice(8, 12)}-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 20)}`;
}

// Coarse browser, OS and device class, named as posthog-js names them, for the Web Analytics
// breakdowns. Ingestion doesn't derive these from the user agent on its own.
export function deviceProperties(ua: string): Record<string, string> {
  const ios = /iPhone|iPad|iPod/.test(ua);
  const browser = /Edg(e|A|iOS)?\//.test(ua) ? "Microsoft Edge"
    : /OPR\/|Opera/.test(ua) ? "Opera"
    : /SamsungBrowser/.test(ua) ? "Samsung Internet"
    : /FxiOS/.test(ua) ? "Firefox iOS"
    : /Firefox\//.test(ua) ? "Firefox"
    : /CriOS/.test(ua) ? "Chrome iOS"
    : /Chrome\//.test(ua) ? "Chrome"
    : ios ? "Mobile Safari"
    : /Safari\//.test(ua) ? "Safari"
    : "Other";
  const os = ios ? "iOS"
    : /Android/.test(ua) ? "Android"
    : /Windows/.test(ua) ? "Windows"
    : /CrOS/.test(ua) ? "Chrome OS"
    : /Mac OS X/.test(ua) ? "Mac OS X"
    : /Linux/.test(ua) ? "Linux"
    : "Other";
  const device = /iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua)) ? "Tablet"
    : /Mobi|iPhone|iPod|Android/.test(ua) ? "Mobile"
    : "Desktop";
  return { $browser: browser, $os: os, $device_type: device };
}
