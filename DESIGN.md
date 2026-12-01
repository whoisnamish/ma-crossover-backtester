# DESIGN.md: MA Backtester

Built from the shipped code in `web/src/app/globals.css`, `web/src/app/page.tsx` and `web/src/components/landing/`. The direction is a **dark-green research instrument (palette: green #097054, yellow #FFDE00, blue #6599FF, orange #FF9900)**: a deep navy background, a cold horizon glow and hairline borders. Type is a light sans with italic serif accents, and monospace is used for labels, data and buttons. Motion quality follows the author's Rewind project.

## Structure
- `/` is the **product site**: an animated hero, then *What it is*, *How it works*, *Research and analysis* (real figures from `research.json`), *Methodology*, and a final call to action.
- `/backtester` is the **application**. Old links such as `/?t=SPY&cost=us_retail` redirect there with the same query string (see `next.config.ts`).
- `/research`, `/methodology` and `/disclaimer` are reading pages that share the same column and tokens.

## Colour
| Token | Value | Use |
|---|---|---|
| `--bg` | #030814 | page background |
| `--card` / `--card-2` | #08112a / #0e1a38 | surfaces, inset areas |
| `--sep` / `--line` | blue-white at 14% / 20% | 1px hairlines and borders |
| `--label` | #eef3ff (secondary at 70%, tertiary at 46%) | text |
| `--glow` | #9cc4ff | accents, serif words, focus, indicators |
| hero | navy → #0b2a6b → #5a8fe6 → #b9d4ff | horizon gradient, as in the reference |

Series inks:
- strategy #5b9bff
- hold #aeb6cc
- short SMA #ffb347
- long SMA #63e6e2
- buy #3ddc84
- sell / wrong #ff5c5c

## Type
- **Inter** for display and body. It is light (400) at large sizes, with tracking down to −0.045em.
- **Instrument Serif italic** for one or two accent words per headline.
- **JetBrains Mono**, uppercase with 0.08em tracking, for tags, nav, buttons, field labels and table heads.

## Surfaces
- **Cards:** a subtle top-lit gradient, a 1px inner hairline and 14px corners.
- **Inputs:** dark wells with a hairline border and a glow ring on focus.
- **Buttons:** 6px corners and mono caps. Light buttons are primary; dark outlined buttons are secondary.
- **Sections** on the landing page are split by full-width hairlines, with dotted-grid fills in the visual cells.

## Motion
- Entrances rise 18px and fade in, using critically damped springs. Scroll reveals fire once.
- Each route change fades and rises in (`app/template.tsx`).
- The hero chart draws itself over 5.2s. Buy and sell markers light up as the playhead passes each crossover, and the arrow texture drifts slowly.
- Diagrams draw only once they scroll into view.
- Only transform, opacity and stroke-dashoffset animate. Under `prefers-reduced-motion`, everything renders fully drawn and static.
