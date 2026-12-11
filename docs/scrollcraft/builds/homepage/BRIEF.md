# The Income Tracker homepage: brief

**Self-authored under explicit creative delegation.** The owner asked for the homepage to be
redesigned and rebuilt with scroll-craft, using renders and screenshots instead of generated
imagery, and said: "you have freedom to make any design or UI/UX decisions that come up." No
quotations below are the owner's; every answer is an authored decision, grounded in the repository
(README, `docs/LANDING_REDESIGN_PLAN.md`, `docs/BRANDING.md`, the live app) where it says so.

## Evidence (what is true about the product)

- Free, no account needed, no bank login (no open banking, no Plaid). Data lives in the browser;
  optional sign-in syncs it. Export any time.
- Imports CSV, OFX, QFX, QIF, CAMT and PDF statements, read in the browser. 27 UK bank export
  guides exist as pages. A US experience exists at `/us/`.
- Subscriptions are detected from the ledger with cadence and yearly cost. Pay & tax, Allocate,
  Goals and a widget dashboard exist.
- The code is public on GitHub under MIT (checked: `private: false`, `license: MIT`).
- The homepage's job, per the redesign plan: get a visitor to their **first imported statement**.
  The plan also asks for real screenshots, one CTA label, the action above the fold on phones, a
  warmer light design with dark mode, no sound and less decorative motion.

Assumption, not evidence: visitors arrive with a vague sense that their money "goes somewhere" and a
statement sitting unread in their banking app.

## The eight topics

1. **Vibe:** sorted, honest, calm, a little satisfying. References: a bank statement next to a
   hand-ruled household ledger; the moment a coin sorter drops coins into the right tubes; the
   two-column layout of a double-entry book.
2. **Journey:** the statement you already have, then watching it become a month, then what it finds
   (subscriptions), then the year it adds up to, then what you never hand over (bank login), then
   where to get your file, then the drop zone.
3. **Energy:** calm open, one intense passage (the sort), quiet after, brisk reference, a still,
   satisfying close.
4. **Feeling, and the one moment:** see the curve below. The moment: *watching the lines of a bank
   statement pass through the middle of the page and come out the other side as a sorted budget.*
5. **What no other site does:** the page's own divider is the importer. Every statement line that
   crosses it is rewritten by the app's real code (merchant cleaned, category assigned).
6. **Distance from premium-minimal:** "dense, editorial" for the statement side (small mono figures,
   ruled lines); warm and plain for the tracker side. Light by default with a true dark mode.
7. **One world or scenes:** distinct scenes held in one tension: a split stage.
8. **Assets:** no photography. Real renders of the app on its sample ledger
   (`scripts/render-landing-shots.mjs`), and statements/ledger rows as real markup.

## Grammar: Split stage

Two sides held in tension for the whole page: **your statement** (cold, institutional paper) and
**your month** (the app's warm frame). The argument is a before and after, and the page goes
somewhere specific: the month side wins and takes the whole screen at the close.

Why the other seven lost:
- *Filmic one-shot*: needs footage and a single emotional film; this product's honest pitch is a
  transformation you can inspect, not a mood.
- *Chaptered editorial*: right for a manifesto; the visitor here wants to do something, not read.
- *Live surface*: the closest runner-up. It bans headline typography and marketing copy, which this
  page needs for search (one `h1`, bank guides, FAQ) and for first-time visitors who do not yet know
  what the app is.
- *Continuous world*: no real geography to travel through.
- *Typographic poster*: the product is numbers and rows; a poster of words undersells it.
- *Gallery / catalog*: there is one product, not a range.
- *Rhythmic cutlist*: wrong energy for money; calm is the brand promise.

**Bans honoured:** no full-bleed anything before the resolve, no centred copy, no corner-anchored
hero, no symmetric close, no `pan`, no `spotlight`, no `magnet`, no `scrub`, no `drift` (two grounds,
one per side, and they hold). Neither column is decorative.

**Chrome:** no bar. The seam carries both side labels, a progress tick, clickable stops and the
small site menu at its cap.

## Signature move: the seam sorts

The divider between the two grounds is a scanner. In the peak act each raw statement line slides
from the statement side into the month side. The part of the line still left of the seam shows the
bank's text; the part that has crossed shows what the app's real importer makes of it
(`cleanMerchantName`, `suggestCategory`), computed on the page from labelled example rows. A line
caught halfway is half raw, half sorted. Scrolling back un-sorts it. One honest row stays
"Unsorted", because that is what the real code returns for it.

## Tell-someone sentence

"It's the site where the lines of a bank statement slide through the middle of the page and come
out the other side as a budget."

## Journey (beats)

```
1  Recognition   the statement you already have, unread
2  Turn          it becomes a sorted month, in front of you
3  Discovery     the repeats were subscriptions all along
4  Perspective   twelve of these are a year, and a plan
5  Relief        nothing to log in to; it stays on your device
6  Practical     where to get your statement, answers to the worries
7  Commitment    drop your file here
```

## Feeling curve (written before the acts)

```
1  Wry recognition   raw descriptors ("TESCO STORES 4261", "TFL TRAVEL CHARGE") on statement paper, beside an empty month
2  Satisfaction      PEAK: each line passes through the seam and is rewritten, totals settle on the month side
3  Mild surprise     the same three charges repeat down three statements; the month side wipes open on Subscriptions
4  Calm perspective  twelve sheets stack on the left; the dashboard's year sits on the right
5  Relief            the bank-login form you never fill in, beside "Saved on this device"
6  Assurance         plain lists: your bank's export steps, the questions people ask, free tools
7  Resolve           the seam retreats to the edge; the month side fills the screen with a drop zone
```

**The peak:** act 2. Largest span on the page (3.4 viewport-heights). The act before it (the hero)
is the quietest moving thing on the page: only slow parallax.

**Authored silence:** none. The hero's stillness is the quiet before the peak; there is no empty
viewport.

## Score

| # | Beat | Device | Why this one |
|---|---|---|---|
| 1 | Recognition | `parallax` (flow) | Layered planes on both sides (statement pages; app screenshots) separate gently: depth, not motion |
| 2 | Turn (peak) | `pin` 3.4 + bespoke seam sort | The frame must hold still so the eye can watch each line cross |
| 3 | Discovery | `reveal` | A wipe is a change of state: payments become subscriptions |
| 4 | Perspective | `pin` 1.6 + seam shift | The seam leans left as the year view widens: the month side starts winning |
| 5 | Relief | `kinetic` | One headline assembles by lines; the only kinetic type on the page |
| 6 | Practical | `flow` + `in` | Administrative content, compressed, short stagger |
| 7 | Commitment | `pin` 1.3 + seam collapse | The collapse is the ending; the CTA is an actual input (file drop) |

Families: parallax, pin, reveal, kinetic, flow (5). No family twice in a row. Zero `scrub`.
Seven acts, about 11.5 viewport-heights at desktop, outside the 13.6 to 13.8vh band.

## Layer contract (hero)

| Plane | Asset | Movement | Rule |
|---|---|---|---|
| Statement far | Last month's statement page (markup) | parallax -1.2, blurred, smaller | Never covers copy |
| Statement mid | This month's statement page (markup, real descriptors) | parallax -0.5 | Rows are the same rows the peak sorts |
| Month far | Dashboard render | parallax -1.4, blurred | Sits behind the ledger |
| Month mid | Ledger render in a window | parallax -0.6 | Anchored to the seam edge |
| Month near | Phone render (Subscriptions) | parallax +0.6, overlaps the ledger | The overtaking move |
| Copy | Real `h1`, paragraph, CTA | 1x | Always readable |

Mobile: the seam turns horizontal. Statement above, month below, in every act. The hero shows the
statement as a short strip so the `h1` and the import button sit in the first screen.

## One label per intent

- Import: **Import a statement** (hero, close; also the whole page is a drop target).
- Example data: **Try it with example data**.
- Enter the app without importing: **Open the tracker** (seam cap only).

---

## Revision, 2026-12-10: the hero tells one sentence

Owner feedback on the preview: the two sides read like two separate websites, and the header row added nothing. Changes:

- The header row (brand, site links, "Open the tracker") is gone and the content moves up. The footer already carries every link, and the brand now sits in the After kicker.
- The two hero headlines are one sentence told across the seam. **Before:** "Your bank statement already knows where your money went. It's all in there, written as TESCO STORES 4261 and TFL TRAVEL CHARGE. Nobody reads it." **After:** "Drop it into The Income Tracker. We'll read it for you."
- A hinge (an arrow laid on the seam at headline height) carries the eye from one side to the other. The seam's line now sits under the page so the hinge covers it, and the seam labels read Before and After.
- On a phone the sentence runs top to bottom: Before, a downward hinge, then After with the call to action. The example statement is dropped from the phone hero because the next act opens on it.
