# Fingerprints

Every site you build with **scroll-craft** gets one row here, appended after it
ships. The registry exists so your next build can prove it is a different page
rather than a re-skin of one you already made.

This file is **yours**. It starts empty on purpose: the gate is about not
repeating *yourself*, so it has nothing to say until you have built something.

The rules and the gate live in the skill's
`references/uniqueness.md`. Short version:

**A new build must differ from EVERY row below on at least 4 of the 6
dimensions.** Four against each row individually, not four on average across the
table. If a planned build fails, change the plan. Never edit a row to make room
for it.

The six dimensions are: **grammar**, **nav treatment**, **hero device**,
**act-sequence shape**, **close pattern**, **signature move**.

Dimension 6 is free, because a signature move is unique by definition. So the
gate really asks for three more out of the remaining five, and a build that
changes only grammar and world will fail it.

---

## The registry

| Build | Grammar | Nav treatment | Hero device | Act-sequence shape | Close pattern | Signature move | World | Port |
|---|---|---|---|---|---|---|---|---|
| Income Tracker homepage (2026-12) | Split stage: statement side (cool paper, mono) against month side (warm frame), held for the whole page | Fixed seam chrome: the divider carries side labels and six clickable stops; no bar | Two-sided layered hero: statement sheets on one ground, real app screenshots on the other, each side at its own parallax depths | 7 acts, ~11.5vh: flow, pin 3.4 (peak), flow, pin 1.7, flow, flow, pin 1.35 | The seam runs to the edge and the month side takes the screen, with a drop zone for the visitor's own file | The seam sorts: each statement line crosses the divider clipped in two, raw bank text on one side and the app's real importer output on the other | Personal finance, light and dark | React 19 + Vite, engine copied unmodified |


---

## What is taken

Add a bullet here whenever a build claims something a later build should avoid
reusing: a grammar, a nav treatment, a close pattern, a signature move, an
act-count-and-length band. The shared columns are what the next build inherits
as a constraint, so writing them down is the whole point.

- **Split stage** grammar with a fixed seam as the only chrome.
- **Seam collapse** close (divider runs to an edge, one side takes the screen).
- **Content passes through a divider and is transformed by the crossing** as a signature move.

---

## Appending a row

After shipping, add one line to the table and one bullet to **What is taken** if
the build claimed something new. Fill every column. Say what the build shares
with existing rows.

Rows are append-only. A build that has been superseded stays in the table,
because the space it occupies is still occupied.

---

## Worked example

The skill's author kept a registry of twelve builds across eight page grammars.
If you want to see what a filled-in table looks like, and which shapes tend to
collide, read `EXAMPLES.md` in the scroll-craft repository. Treat it as
illustration only: those rows are somebody else's builds and they do **not**
constrain yours.
