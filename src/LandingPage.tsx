import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, Check, FileUp, Lock } from "lucide-react";
import { BANK_GUIDES } from "./generated/bankGuides";
import { LANDING_COPY, rememberLandingRegion, type LandingCopy, type StatementLine } from "./landingContent";
import { cleanMerchantName, suggestCategory } from "./importer";
import { track } from "./analytics";
import type { RegionKey } from "./region";
import engineCss from "./landing/scrollcraft.css?raw";
import pageCss from "./landing/landing.css?raw";

// ─── The homepage: a split stage ──────────────────────────────────────────────
//
// Two sides are held in tension for the whole page: the bank statement a visitor already has
// (left, or above on a phone) and the month it becomes in the tracker (right, or below). The divider
// between them is the page's only chrome. At the close it retreats to the edge and the month side
// takes the whole screen, with a drop zone for the visitor's own file.
//
// Motion comes from two places. The scrollcraft engine (src/landing/scrollcraft.js, unmodified)
// drives pinned acts, parallax, wipes, kinetic type and entrance fades from data-sc-* attributes.
// This file adds the page's own move, the seam sort: statement lines slide through the divider and
// come out rewritten by the app's real importer (cleanMerchantName, suggestCategory).
//
// The server render, the first client render, no-JS readers and reduced motion all get the
// finished state: every statement line already sorted on the month side.
// The planning behind it lives in docs/scrollcraft/builds/homepage/BRIEF.md.

type Sorted = {
  i: number;
  line: StatementLine;
  amount: number;
  name: string;
  category: string;
  income: boolean;
};

type Group = { category: string; members: Sorted[]; totals: number[] };

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
const span = (v: number, a: number, b: number) => clamp01((v - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// What the app's importer makes of each line. The same functions run when a real file is imported.
function sortStatement(lines: ReadonlyArray<StatementLine>) {
  const rows: Sorted[] = lines.map((line, i) => {
    const amount = line.in != null ? line.in : -(line.out ?? 0);
    const suggestion = suggestCategory(line.desc, amount, [], "");
    const income = suggestion.kind === "income";
    return { i, line, amount, name: cleanMerchantName(line.desc), category: income ? "Income" : suggestion.category || "Unsorted", income };
  });
  const firstSeen = new Map<string, number>();
  rows.forEach((row) => { if (!firstSeen.has(row.category)) firstSeen.set(row.category, row.i); });
  const rank = (c: string) => (c === "Income" ? -1 : c === "Unsorted" ? 1000 : firstSeen.get(c)!);
  const groups: Group[] = [...firstSeen.keys()]
    .sort((a, b) => rank(a) - rank(b))
    .map((category) => {
      const members = rows.filter((row) => row.category === category);
      let running = 0;
      return { category, members, totals: members.map((m) => (running += Math.abs(m.amount))) };
    });
  return { rows, groups };
}

function money(region: RegionKey, locale: string) {
  const f = new Intl.NumberFormat(locale, { style: "currency", currency: region === "US" ? "USD" : "GBP" });
  return (n: number) => f.format(n);
}

// A product screenshot, rendered from the real app by scripts/render-landing-shots.mjs. Both themes
// are in the markup and CSS shows the one that matches html[data-theme]; the hidden one is lazy and
// display:none, so the browser never fetches it.
function Shot({ region, name, alt, className, w, h, parallax, eager }: { region: RegionKey; name: string; alt: string; className?: string; w: number; h: number; parallax?: string; eager?: boolean }) {
  const key = region === "US" ? "us" : "gb";
  return (
    <div className={className} data-sc-parallax={parallax}>
      <img className="lp-img lp-img--light" src={`/landing/${key}-light-${name}.webp`} alt={alt} width={w} height={h} loading={eager ? undefined : "lazy"} decoding="async" />
      <img className="lp-img lp-img--dark" src={`/landing/${key}-dark-${name}.webp`} alt={alt} width={w} height={h} loading="lazy" decoding="async" />
    </div>
  );
}

function Sheet({ copy, month, lines, fmt, className, label, children }: { copy: LandingCopy; month: string; lines: ReadonlyArray<StatementLine>; fmt: (n: number) => string; className?: string; label?: string; children?: ReactNode }) {
  return (
    <div className={`lp-sheet ${className ?? ""}`}>
      <div className="lp-sheet-head">
        <span>{copy.statementTitle}</span>
        <span>{month}</span>
      </div>
      {label && <div className="lp-sheet-label">{label}</div>}
      <ol className="lp-sheet-rows">
        {lines.map((line, i) => (
          <li key={i}>
            <span className="lp-sd">{line.date}</span>
            <span className="lp-sx">{line.desc}</span>
            <span className="lp-sa">{line.in != null ? `+${fmt(line.in)}` : fmt(-(line.out ?? 0))}</span>
          </li>
        ))}
      </ol>
      {children}
    </div>
  );
}

const STOPS: Array<{ id: string; label: string }> = [
  { id: "sort", label: "Sorted" },
  { id: "subscriptions", label: "Repeats" },
  { id: "year", label: "The year" },
  { id: "privacy", label: "Private" },
  { id: "reference", label: "Your bank" },
  { id: "closing", label: "Import" },
];

export default function LandingPage({
  onEnter,
  onFeedback,
  onImportFile,
  onTrySample,
  region = "GB",
}: {
  onEnter: () => void;
  onFeedback: () => void;
  onImportFile?: (file: File) => void;
  onTrySample?: () => void;
  region?: RegionKey;
}) {
  const copy = LANDING_COPY[region];
  const fmt = useMemo(() => money(region, copy.locale), [region, copy.locale]);
  const { rows, groups } = useMemo(() => sortStatement(copy.statement), [copy.statement]);
  const income = rows.filter((r) => r.income).reduce((s, r) => s + r.amount, 0);
  const spent = rows.filter((r) => !r.income).reduce((s, r) => s - r.amount, 0);
  const unsorted = rows.filter((r) => r.category === "Unsorted").length;
  const year = new Date().getFullYear();
  const doneTally = `${rows.length} lines read${unsorted ? `. ${unsorted === 1 ? "One is" : `${unsorted} are`} yours to sort, once.` : " and sorted."}`;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [current, setCurrent] = useState<string>("");

  function remember() {
    try {
      localStorage.setItem("hasSeenLanding", "1");
    } catch {
      // Not remembered: the homepage shows again next visit.
    }
  }

  function enter(cta: "nav" | "closing") {
    track("landing_cta", { cta, region });
    remember();
    onEnter();
  }

  function importFile(file: File, via: "picker" | "drop") {
    track("landing_cta", { cta: "import", via, region });
    remember();
    if (onImportFile) onImportFile(file);
    else onEnter();
  }

  function trySample(cta: "hero" | "closing") {
    track("landing_cta", { cta: `sample_${cta}`, region });
    remember();
    if (onTrySample) onTrySample();
    else onEnter();
  }

  function pickFile(cta: "hero" | "closing") {
    track("landing_cta", { cta: `pick_${cta}`, region });
    fileRef.current?.click();
  }

  // Conversion tracking (see src/analytics.ts): a view, each section the first time it is on
  // screen, and clicks on links out to the static pages by the part of the page they were in.
  useEffect(() => {
    track("landing_view", { region });
    const seen = new Set<string>();
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                const section = (entry.target as HTMLElement).dataset.section;
                if (!entry.isIntersecting || !section || seen.has(section)) continue;
                seen.add(section);
                track("landing_section_seen", { section, region });
              }
            },
            { threshold: 0.15 },
          );
    document.querySelectorAll<HTMLElement>("[data-section]").forEach((el) => observer?.observe(el));
    function onClick(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!link || !link.closest(".lp-root")) return;
      const href = link.getAttribute("href") ?? "";
      if (!href.startsWith("/")) return;
      const area = link.closest(".lp-footer") ? "footer" : link.closest(".lp-links") ? "nav" : (link.closest<HTMLElement>("[data-section]")?.dataset.section ?? "other");
      const dest = href.split("/")[1]?.replace(/\.html$/, "") || "home";
      track("landing_link", { area, dest, region });
    }
    document.addEventListener("click", onClick, true);
    return () => {
      observer?.disconnect();
      document.removeEventListener("click", onClick, true);
    };
  }, [region]);

  // The app shell locks page scroll; the homepage scrolls as a document.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = "unset";
    body.style.overflow = "unset";
    html.classList.add("lp-doc");
    window.scrollTo(0, 0);
    return () => {
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
      html.classList.remove("lp-doc");
    };
  }, []);

  // The whole page is a drop target for a statement file.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const enterH = (e: DragEvent) => { if (!hasFiles(e)) return; depth++; setDragging(true); };
    const leaveH = (e: DragEvent) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) setDragging(false); };
    const overH = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const dropH = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) importFile(file, "drop");
    };
    window.addEventListener("dragenter", enterH);
    window.addEventListener("dragleave", leaveH);
    window.addEventListener("dragover", overH);
    window.addEventListener("drop", dropH);
    return () => {
      window.removeEventListener("dragenter", enterH);
      window.removeEventListener("dragleave", leaveH);
      window.removeEventListener("dragover", overH);
      window.removeEventListener("drop", dropH);
    };
    // importFile reads props that do not change while the homepage is up.
  }, []);

  // The engine. Loaded after paint, so the server render and crawlers never depend on it.
  useEffect(() => {
    let dead = false;
    let api: { destroy(): void } | null = null;
    void import("./landing/scrollcraft.js").then(() => {
      const engine = (window as unknown as { ScrollCraft?: { mount(root: Element): { destroy(): void } } }).ScrollCraft;
      if (dead || !engine || !rootRef.current) return;
      api = engine.mount(rootRef.current);
    });
    return () => {
      dead = true;
      api?.destroy();
    };
  }, [region]);

  // The page's own motion: the seam sort, the seam's position and the current stop.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqWide = window.matchMedia("(min-width: 861px)");
    const sortSection = root.querySelector<HTMLElement>('[data-section="sort"]');
    const stage = sortSection?.querySelector<HTMLElement>(".lp-sort-stage") ?? null;
    const closeSection = root.querySelector<HTMLElement>('[data-section="closing"]');
    const closeStage = closeSection?.querySelector<HTMLElement>(".lp-close-stage") ?? null;
    const seamProbe = stage?.querySelector<HTMLElement>("[data-seam-line]") ?? null;
    const n = rows.length;
    const srcs = Array.from({ length: n }, (_, i) => stage?.querySelector<HTMLElement>(`[data-src="${i}"]`) ?? null);
    const dsts = Array.from({ length: n }, (_, i) => stage?.querySelector<HTMLElement>(`[data-dst="${i}"]`) ?? null);
    const travs = Array.from({ length: n }, (_, i) => stage?.querySelector<HTMLElement>(`[data-trav="${i}"]`) ?? null);
    const groupEls = groups.map((g) => stage?.querySelector<HTMLElement>(`[data-grp="${g.category}"]`) ?? null);
    const tally = stage?.querySelector<HTMLElement>("[data-tally]") ?? null;
    const empty = stage?.querySelector<HTMLElement>("[data-empty]") ?? null;
    const sumIn = stage?.querySelector<HTMLElement>("[data-sum-in]") ?? null;
    const sumOut = stage?.querySelector<HTMLElement>("[data-sum-out]") ?? null;
    const sumLeft = stage?.querySelector<HTMLElement>("[data-sum-left]") ?? null;
    const stopEls = STOPS.map((s) => root.querySelector<HTMLElement>(`[data-section="${s.id}"]`));

    type Geo = { sx: number; sy: number; dx: number; dy: number; w: number; h: number };
    let geo: Geo[] = [];
    let seamAt = 0;
    let vertical = true;
    const state: number[] = rows.map(() => -1);
    let lastArrived = -1;
    let lastStop = "";
    let frame = 0;
    let live = false;

    function writeTotals(arrived: number) {
      let inSum = 0;
      let outSum = 0;
      for (let i = 0; i < arrived; i++) {
        if (rows[i].income) inSum += rows[i].amount;
        else outSum -= rows[i].amount;
      }
      if (sumIn) sumIn.textContent = fmt(inSum);
      if (sumOut) sumOut.textContent = fmt(outSum);
      if (sumLeft) sumLeft.textContent = fmt(inSum - outSum);
      if (tally) tally.textContent = arrived >= n ? doneTally : `${arrived} of ${n} lines sorted`;
      empty?.classList.toggle("is-gone", arrived > 0);
      groups.forEach((g, gi) => {
        const el = groupEls[gi];
        if (!el) return;
        const here = g.members.filter((m) => m.i < arrived).length;
        el.classList.toggle("is-pending", here === 0);
        const total = el.querySelector<HTMLElement>("[data-grp-total]");
        if (total) total.textContent = here ? fmt(g.totals[here - 1]) : "";
      });
    }

    function setLive(on: boolean) {
      live = on;
      stage?.setAttribute("data-sort", on ? "live" : "done");
      state.fill(-1);
      lastArrived = -1;
      if (!on) {
        srcs.forEach((el) => el?.classList.remove("is-flying", "is-done"));
        dsts.forEach((el) => el?.classList.remove("is-pending"));
        travs.forEach((el) => el?.classList.remove("is-flying"));
        writeTotals(n);
      }
    }

    function layout() {
      if (!stage || !seamProbe) return;
      // Measure the resting layout: rows in flight are hidden, never moved, so rects are stable.
      const base = stage.getBoundingClientRect();
      const seam = seamProbe.getBoundingClientRect();
      vertical = seam.height > seam.width;
      seamAt = vertical ? seam.left + seam.width / 2 - base.left : seam.top + seam.height / 2 - base.top;
      geo = rows.map((_, i) => {
        const s = srcs[i]!.getBoundingClientRect();
        const d = dsts[i]!.getBoundingClientRect();
        return { sx: s.left - base.left, sy: s.top - base.top, dx: d.left - base.left, dy: d.top - base.top, w: d.width, h: d.height };
      });
      travs.forEach((el, i) => {
        if (!el) return;
        el.style.width = `${geo[i].w}px`;
        el.style.height = `${geo[i].h}px`;
      });
      state.fill(-1);
    }

    function sortFrame() {
      if (!sortSection || !stage) return;
      const r = sortSection.getBoundingClientRect();
      const vh = window.innerHeight;
      if (r.bottom < -vh || r.top > vh * 1.5) return;
      const p = clamp01(-r.top / Math.max(1, r.height - vh));
      const lead = 0.06;
      const step = 0.72 / n;
      const len = 0.2;
      let arrived = 0;
      let sig = "";
      for (let i = 0; i < n; i++) {
        const t = span(p, lead + i * step, lead + i * step + len);
        const phase = t <= 0 ? 0 : t >= 1 ? 2 : 1;
        if (phase === 2) arrived = i + 1;
        const src = srcs[i];
        const dst = dsts[i];
        const trav = travs[i];
        if (!src || !dst || !trav) continue;
        if (phase !== state[i]) {
          src.classList.toggle("is-flying", phase === 1);
          src.classList.toggle("is-done", phase === 2);
          dst.classList.toggle("is-pending", phase !== 2);
          trav.classList.toggle("is-flying", phase === 1);
          state[i] = phase;
        }
        if (phase !== 1) continue;
        const g = geo[i];
        const e = easeInOut(t);
        // The line rides across the seam first and settles into its row as it lands.
        const across = smooth(span(t, 0.2, 1));
        const x = g.sx + (g.dx - g.sx) * (vertical ? e : across);
        const y = g.sy + (g.dy - g.sy) * (vertical ? across : e);
        trav.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        const local = vertical ? Math.min(g.w, Math.max(0, seamAt - x)) : Math.min(g.h, Math.max(0, seamAt - y));
        trav.style.setProperty("--cut", `${local.toFixed(1)}px`);
        sig += `${i}@${Math.round(x / 8)},${Math.round(y / 8)};`;
      }
      // What this stage paints, for the scrollcraft verify harness (docs/scrollcraft, verify step).
      stage.setAttribute("data-sc-verify-state", `${arrived}|${sig}`);
      if (arrived !== lastArrived) {
        writeTotals(arrived);
        lastArrived = arrived;
      }
    }

    function seamFrame() {
      if (!closeSection) return;
      const r = closeSection.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = clamp01(-r.top / Math.max(1, r.height - vh));
      const k = mqMotion.matches ? (r.top < vh * 0.5 ? 1 : 0) : smooth(span(p, 0.02, 0.62));
      root!.style.setProperty("--seam", (50 * (1 - k)).toFixed(3));
      root!.style.setProperty("--collapse", k.toFixed(4));
      root!.classList.toggle("is-closed", k > 0.98);
      closeStage?.setAttribute("data-sc-verify-state", (50 * (1 - k)).toFixed(1));
      if (closeStage) {
        if (k >= 1) closeStage.setAttribute("data-sc-verify-hold", "true");
        else closeStage.removeAttribute("data-sc-verify-hold");
      }
    }

    function stopFrame() {
      const vh = window.innerHeight;
      let at = "";
      stopEls.forEach((el, i) => { if (el && el.getBoundingClientRect().top <= vh * 0.5) at = STOPS[i].id; });
      if (at !== lastStop) {
        lastStop = at;
        setCurrent(at);
      }
    }

    function tick() {
      frame = 0;
      if (live) sortFrame();
      seamFrame();
      stopFrame();
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(tick); }
    function refresh() {
      setLive(!mqMotion.matches && Boolean(stage));
      layout();
      schedule();
    }

    refresh();
    // Fonts move rows a little as they arrive; measure again when they do.
    void document.fonts?.ready.then(refresh);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", refresh);
    mqMotion.addEventListener("change", refresh);
    mqWide.addEventListener("change", refresh);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", refresh);
      mqMotion.removeEventListener("change", refresh);
      mqWide.removeEventListener("change", refresh);
    };
  }, [rows, groups, fmt, doneTally]);

  function goTo(id: string) {
    const el = rootRef.current?.querySelector<HTMLElement>(`[data-section="${id}"]`);
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const extra = id === "closing" ? Math.max(0, el.offsetHeight - window.innerHeight) : 0;
    window.scrollTo({ top: top + extra, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  const loginNote = region === "US" ? "No Plaid, no bank password, no third party between you and your account." : "No open banking, no bank password, no third party between you and your account.";
  const prev = copy.repeats[1];
  const prevLines = copy.statement.slice(0, 7).map((l) => ({ ...l, date: l.date.replace(copy.statementMonth.slice(0, 3), prev.month.slice(0, 3)) }));

  return (
    <div className={`lp-root${dragging ? " is-dragging" : ""}`} ref={rootRef} style={{ "--seam": 50, "--collapse": 0 } as CSSProperties}>
      <style>{engineCss}</style>
      <style>{pageCss}</style>

      <input
        ref={fileRef}
        type="file"
        hidden
        accept=".csv,.ofx,.qfx,.qif,.pdf,.xml,.txt,text/csv,application/pdf"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) importFile(file, "picker");
          e.target.value = "";
        }}
      />

      {/* The two grounds and the seam: the page's only fixed chrome. */}
      <div className="lp-grounds" aria-hidden="true">
        <div className="lp-ground lp-ground--month" />
      </div>
      <nav className="lp-seam" aria-label="Page">
        <span className="lp-seam-line" aria-hidden="true" />
        <span className="lp-seam-label lp-seam-label--l" aria-hidden="true">Statement</span>
        <span className="lp-seam-label lp-seam-label--r" aria-hidden="true">Month</span>
        <ol className="lp-stops">
          {STOPS.map((stop) => (
            <li key={stop.id}>
              <button type="button" className={`lp-stop${current === stop.id ? " is-current" : ""}`} aria-current={current === stop.id ? "true" : undefined} onClick={() => goTo(stop.id)}>
                <span className="lp-stop-dot" aria-hidden="true" />
                <span className="lp-stop-label">{stop.label}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div className="lp-drop-veil" aria-hidden="true">
        <div className="lp-drop-veil-inner">
          <FileUp size={28} aria-hidden="true" />
          <strong>Drop it here to import</strong>
          <span>Read on your device. Never uploaded.</span>
        </div>
      </div>

      <main className="lp-page">
        {/* ════ 1 · RECOGNITION: two grounds, two headlines, layered planes ════ */}
        <section data-section="hero" data-sc-act="flow" className="lp-hero lp-split">
          <div className="lp-side lp-side--statement">
            <a className="lp-brand" href={region === "US" ? "/us/" : "/"}>
              <img src="/icon.svg" alt="" width={28} height={28} />
              <span>The Income Tracker</span>
            </a>
            <div className="lp-hero-copy">
              <p className="lp-kicker">Your statement</p>
              <p className="lp-display lp-display--statement">{copy.heroStatement}</p>
              <p className="lp-lede">{copy.heroStatementSub}</p>
            </div>
            <div className="lp-hero-art lp-hero-art--statement" aria-hidden="true">
              <div className="lp-plane lp-plane--far" data-sc-parallax="1.1">
                <Sheet copy={copy} month={prev.month} lines={prevLines} fmt={fmt} className="lp-sheet--far" />
              </div>
              <div className="lp-plane lp-plane--mid" data-sc-parallax="0.35">
                <Sheet copy={copy} month={copy.statementMonth} lines={copy.statement} fmt={fmt} className="lp-sheet--mid" label="Example statement" />
              </div>
            </div>
          </div>

          <div className="lp-side lp-side--month">
            <nav className="lp-links" aria-label="Site">
              {copy.nav.map((link) => <a key={link.href} href={link.href}>{link.label}</a>)}
              <a href={copy.switchTo.href} hrefLang={copy.switchTo.region === "US" ? "en-US" : "en-GB"} onClick={() => rememberLandingRegion(copy.switchTo.region)}>{copy.switchTo.label}</a>
              <button type="button" className="lp-btn lp-btn--quiet" onClick={() => enter("nav")}>Open the tracker</button>
            </nav>
            <div className="lp-hero-copy">
              <p className="lp-kicker">Your month</p>
              <h1 className="lp-display lp-display--hero">Track income and spending without linking your bank.</h1>
              <p className="lp-lede">{copy.heroSub}</p>
              <div className="lp-actions">
                <button type="button" className="lp-btn lp-btn--primary" onClick={() => pickFile("hero")}>
                  <FileUp size={18} aria-hidden="true" /> Import a statement
                </button>
                <button type="button" className="lp-textbtn" onClick={() => trySample("hero")}>
                  or try it with example data <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="lp-hero-art lp-hero-art--month">
              <Shot region={region} name="dashboard" alt="" className="lp-plane lp-shot lp-shot--far" w={2000} h={1250} parallax="1.3" eager />
              <Shot region={region} name="ledger" alt="The tracker's ledger: a month of income and expenses grouped by category" className="lp-plane lp-shot lp-shot--mid" w={2000} h={1250} parallax="0.45" eager />
              <Shot region={region} name="phone" alt="The tracker on a phone, listing subscriptions with what each costs a year" className="lp-plane lp-shot lp-shot--phone" w={780} h={1688} parallax="-0.8" eager />
            </div>
          </div>
        </section>

        {/* ════ 2 · TURN (the peak): every line passes through the seam and comes out sorted ════ */}
        <section data-section="sort" data-sc-act="pin" data-sc-span="3.4" className="lp-sort" aria-labelledby="lp-sort-h2">
          <div className="sc-stage lp-sort-stage lp-split" data-sc-stage data-sort="done">
            <span className="lp-seam-probe" data-seam-line aria-hidden="true" />
            <div className="lp-side lp-side--statement">
              <div className="lp-sort-copy">
                <h2 className="lp-display lp-display--md" id="lp-sort-h2">{copy.sortHeading}</h2>
                <p className="lp-lede lp-lede--sm">{copy.sortBody}</p>
              </div>
              <div className="lp-sheet lp-sheet--sort">
                <div className="lp-sheet-head">
                  <span>{copy.statementTitle}</span>
                  <span>{copy.statementMonth} · example</span>
                </div>
                <ol className="lp-sheet-rows">
                  {rows.map((row) => (
                    <li key={row.i} data-src={row.i}>
                      <span className="lp-sd">{row.line.date}</span>
                      <span className="lp-sx">{row.line.desc}</span>
                      <span className="lp-sa">{row.income ? `+${fmt(row.amount)}` : fmt(row.amount)}</span>
                      <Check className="lp-tick" size={14} aria-hidden="true" />
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="lp-side lp-side--month">
              <div className="lp-month">
                <div className="lp-month-head">
                  <strong>{copy.statementMonth}</strong>
                  <span data-tally>{doneTally}</span>
                </div>
                <p className="lp-month-empty is-gone" data-empty>Waiting for a statement</p>
                <div className="lp-month-groups">
                {groups.map((g) => (
                  <div key={g.category} className={`lp-grp${g.category === "Unsorted" ? " lp-grp--unsorted" : ""}${g.category === "Income" ? " lp-grp--income" : ""}`} data-grp={g.category}>
                    <div className="lp-grp-head">
                      <span>{g.category === "Unsorted" ? "Unsorted: drag it once and it remembers" : g.category}</span>
                      <span data-grp-total>{fmt(g.totals[g.totals.length - 1])}</span>
                    </div>
                    {g.members.map((m) => (
                      <div key={m.i} className="lp-row" data-dst={m.i}>
                        <span className="lp-row-name">{m.name}</span>
                        <span className="lp-row-amt">{m.income ? `+${fmt(m.amount)}` : fmt(-m.amount)}</span>
                      </div>
                    ))}
                  </div>
                ))}
                </div>
                <dl className="lp-month-sum">
                  <div><dt>In</dt><dd data-sum-in>{fmt(income)}</dd></div>
                  <div><dt>Out</dt><dd data-sum-out>{fmt(spent)}</dd></div>
                  <div><dt>Left over</dt><dd data-sum-left>{fmt(income - spent)}</dd></div>
                </dl>
              </div>
            </div>

            {/* The lines in flight. Each is drawn twice: the bank's text on the statement side of the
                seam and the importer's result on the month side, so a line caught on the seam is half
                raw and half sorted. */}
            <div className="lp-travellers" aria-hidden="true">
              {rows.map((row) => (
                <div key={row.i} className="lp-trav" data-trav={row.i}>
                  <div className="lp-trav-raw">
                    <span className="lp-sx">{row.line.desc}</span>
                    <span className="lp-sa">{row.income ? `+${fmt(row.amount)}` : fmt(row.amount)}</span>
                  </div>
                  <div className="lp-trav-clean">
                    <span className="lp-row-name">{row.name}</span>
                    <span className="lp-chip">{row.category}</span>
                    <span className="lp-row-amt">{row.income ? `+${fmt(row.amount)}` : fmt(-row.amount)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ════ 3 · DISCOVERY: the repeats were subscriptions all along ════ */}
        <section data-section="subscriptions" data-sc-act="flow" className="lp-subs lp-split" aria-labelledby="lp-subs-h2">
          <div className="lp-side lp-side--statement">
            <div className="lp-repeats" data-sc-in data-sc-stagger="70">
              {copy.repeats.map((m) => (
                <div className="lp-repeat" key={m.month}>
                  <div className="lp-repeat-head">{copy.statementTitle} · {m.month}</div>
                  {m.lines.map((l, i) => (
                    <div key={i} className={`lp-repeat-line${l.repeat ? " is-repeat" : ""}`}>
                      <span className="lp-sx">{l.desc}</span>
                      <span className="lp-sa">{fmt(-Number(l.amt))}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="lp-side lp-side--month">
            <div className="lp-subs-copy" data-sc-in>
              <h2 className="lp-display lp-display--md" id="lp-subs-h2">The repeats were subscriptions all along.</h2>
              <p className="lp-lede lp-lede--sm">
                Anything paid on a steady rhythm is picked out with what it costs a year and when it is next due.
                Mark one cancelled and it stops counting.
              </p>
            </div>
            <figure className="lp-figure" data-sc-reveal="right" data-sc-reveal-at="0.12 0.46">
              <Shot region={region} name="subscriptions" alt="The Subscriptions page: each repeating payment with its monthly price, next date and yearly cost" className="lp-shot lp-shot--frame" w={2000} h={1250} />
            </figure>
          </div>
        </section>

        {/* ════ 4 · PERSPECTIVE: twelve statements are a year ════ */}
        <section data-section="year" data-sc-act="pin" data-sc-span="1.7" className="lp-year" aria-labelledby="lp-year-h2">
          <div className="sc-stage lp-year-stage lp-split" data-sc-stage>
            <div className="lp-side lp-side--statement">
              <div className="lp-pile" aria-hidden="true">
                {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => (
                  <div key={m} className="lp-pile-sheet" style={{ "--i": i } as CSSProperties}>
                    <span>{copy.statementTitle}</span>
                    <span>{m}</span>
                  </div>
                ))}
              </div>
              <p className="lp-pile-note">Twelve statements a year, read by nobody.</p>
            </div>
            <div className="lp-side lp-side--month">
              <div className="lp-year-copy">
                <h2 className="lp-display lp-display--md" id="lp-year-h2">Twelve of them make a year, and a plan.</h2>
                <p className="lp-lede lp-lede--sm">
                  Your monthly average, where the money flows, what you are on track to save, and where spare cash should go first:
                  a debt, a buffer or savings.
                </p>
              </div>
              <div className="lp-year-art">
                <Shot region={region} name="dashboard" alt="The dashboard: income, spending, surplus and savings rate, with the money flow chart" className="lp-shot lp-shot--frame lp-year-back" w={2000} h={1250} />
                <Shot region={region} name="allocate" alt="The Allocate page comparing debt payoff strategies for a lump sum" className="lp-shot lp-shot--frame lp-year-front" w={2000} h={1250} />
              </div>
            </div>
          </div>
        </section>

        {/* ════ 5 · RELIEF: nothing to log in to ════ */}
        <section data-section="privacy" data-sc-act="flow" className="lp-privacy lp-split" aria-labelledby="lp-privacy-h2">
          <div className="lp-side lp-side--statement">
            <div className="lp-login" aria-hidden="true">
              <div className="lp-login-head"><Lock size={16} /> Online banking</div>
              {copy.loginFields.map((field) => (
                <div className="lp-login-field" key={field}>
                  <span>{field}</span>
                  <span className="lp-login-input" />
                </div>
              ))}
              <div className="lp-login-btn">Log in</div>
              <div className="lp-stamp">Never asked for</div>
            </div>
            <p className="lp-login-note">{loginNote}</p>
          </div>
          <div className="lp-side lp-side--month">
            <div className="lp-privacy-copy">
              <h2 className="lp-display lp-display--md" id="lp-privacy-h2" data-sc-cue="0.08 1 0.16 0" data-sc-kinetic="lines">Nothing to log in to. Nothing leaves your device.</h2>
              <ul className="lp-facts" data-sc-in data-sc-stagger="70">
                <li><strong>Saved in this browser.</strong> Your statement is read on your device and the ledger lives here, not on a server.</li>
                <li><strong>Sync only if you want it.</strong> Sign in later to use it on your phone too. Export everything whenever you like.</li>
                <li><strong>Open source.</strong> <a href="https://github.com/atulghandhi/income-tracker" rel="noopener">Read exactly what happens to your file</a>, line by line.</li>
              </ul>
              <a className="lp-textlink" href="/guides/is-it-safe-to-upload-bank-statements.html">How we keep statements private <ArrowRight size={14} aria-hidden="true" /></a>
            </div>
          </div>
        </section>

        {/* ════ 6 · PRACTICAL: where to get the file, the worries, the free tools ════ */}
        <section data-section="reference" data-sc-act="flow" className="lp-ref lp-split">
          <div className="lp-side lp-side--statement">
            <div className="lp-ref-block" data-sc-in>
              <h2 className="lp-display lp-display--sm" id="lp-banks-h2">{region === "US" ? copy.banksHeading : `CSV export guides for ${BANK_GUIDES.length} UK banks`}</h2>
              <p className="lp-body">
                {copy.banksBody}
                {region !== "US" && <> Only got a PDF? <a href="/guides/import-pdf-bank-statement.html">Import it directly</a>.</>}
              </p>
              <ul className="lp-bank-grid" aria-labelledby="lp-banks-h2">
                {copy.bankNames
                  ? copy.bankNames.map((name) => <li key={name}><span className="lp-bank">{name}</span></li>)
                  : BANK_GUIDES.map((bank) => <li key={bank.slug}><a className="lp-bank" href={`/import/${bank.slug}.html`}>{bank.name}</a></li>)}
              </ul>
            </div>
            <div className="lp-ref-block" data-sc-in>
              <h2 className="lp-display lp-display--sm" id="lp-faq-h2">Questions people ask</h2>
              <dl className="lp-faq-list">
                {copy.faq.map((item) => (
                  <div className="lp-faq-item" key={item.q}>
                    <dt>{item.q}</dt>
                    <dd>{item.a}</dd>
                  </div>
                ))}
              </dl>
              <p className="lp-body">
                More in the <a href="/about.html">about page</a>, the <a href="/privacy.html">privacy policy</a> and the{" "}
                <a href="/guides/is-it-safe-to-upload-bank-statements.html">guide to keeping statements private</a>.
              </p>
            </div>
          </div>
          <div className="lp-side lp-side--month">
            <div className="lp-ref-block" data-sc-in>
              <h2 className="lp-display lp-display--sm" id="lp-res-h2">Guides, calculators and templates</h2>
              <p className="lp-body">{copy.resourcesNote ?? "Free, with or without the tracker."}</p>
              <div className="lp-res-grid">
                {copy.resources.map((r) => (
                  <a className="lp-res-card" href={r.href} key={r.href}>
                    <strong>{r.t}</strong>
                    <span>{r.d}</span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ════ 7 · COMMITMENT: the seam retreats and the month side takes the screen ════ */}
        <section data-section="closing" data-sc-act="pin" data-sc-span="1.35" className="lp-close" aria-labelledby="lp-close-h2">
          <div className="sc-stage lp-close-stage" data-sc-stage>
            <div className="lp-close-statement" aria-hidden="true">
              <Sheet copy={copy} month={copy.statementMonth} lines={[]} fmt={fmt} className="lp-sheet--empty" label="Every line sorted" />
            </div>
            <div className="lp-close-main">
              <div className="lp-close-copy">
                <h2 className="lp-display lp-display--lg" id="lp-close-h2">Your month is one file away.</h2>
                <p className="lp-lede">Free, no sign-up, and the file is read on your device. It is never uploaded.</p>
                <button type="button" className="lp-textbtn" onClick={() => trySample("closing")}>
                  No statement to hand? Try it with example data <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
              <button type="button" className="lp-dropzone" onClick={() => pickFile("closing")}>
                <FileUp size={30} aria-hidden="true" />
                <strong>Import a statement</strong>
                <span>Drop the file anywhere on this page, or choose it here.</span>
                <span className="lp-formats">CSV · OFX · QFX · QIF · PDF</span>
              </button>
            </div>
          </div>
        </section>

        <footer className="lp-footer">
          <span>© {year} The Income Tracker</span>
          <nav aria-label="Footer">
            <a href="/tools/">Calculators</a>
            <a href="/import/">Bank CSV guides</a>
            <a href="/guides/">Guides</a>
            <a href="/compare/">Compare</a>
            <a href="/templates/">Templates</a>
            <a href="/about.html">About</a>
            <button type="button" className="lp-footer-btn" onClick={onFeedback}>Contact us</button>
            <a href="/privacy.html">Privacy Policy</a>
            <a href="/tos.html">Terms of Service</a>
            <a href={copy.switchTo.href} hrefLang={copy.switchTo.region === "US" ? "en-US" : "en-GB"} onClick={() => rememberLandingRegion(copy.switchTo.region)}>{copy.switchTo.label}</a>
            <button type="button" className="lp-footer-btn" onClick={() => enter("closing")}>Open the tracker</button>
          </nav>
        </footer>
      </main>
    </div>
  );
}
