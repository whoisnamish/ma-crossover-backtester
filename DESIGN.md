# DESIGN.md: MA Crossover Backtester

Derived from the shipped build (`web/src/app/globals.css`, `web/src/components/ui/Controls.tsx`). Direction: **Apple-style dark app**. It follows Apple's iOS dark interface and the motion principles from WWDC's *Designing Fluid Interfaces*. There are no decorative backgrounds.

## Principles
Calm, quiet and honest. The number that matters is always the most prominent thing. Every chart title states its finding, and every caption states the assumptions behind it. Nothing moves without a reason.

## Colour (iOS dark system palette)
| Token | Value | Use |
|---|---|---|
| `--bg` | #000000 | page |
| `--card` | #1c1c1e | cards, settings, sheets |
| `--card-2` | #2c2c2e | inputs, inset groups |
| `--fill` | rgba(118,118,128,.24) | segmented track, chips, ghost buttons |
| `--sep` | rgba(84,84,88,.6) | 0.5px hairlines |
| labels | #fff / rgba(235,235,245,.68) / .46 | primary / secondary / tertiary |
| `--accent` | #0a84ff (systemBlue) | buttons, selection, links |

**Series inks**, one meaning everywhere:
- Strategy: blue #0a84ff
- Buy & hold: gray #aeaeb2
- Short SMA: orange #ff9f0a
- Long SMA: mint #63e6e2
- Buy: green #30d158
- Sell and WRONG/lookahead: red #ff453a
- In the market: a 7% blue band

## Type
- **System font stack:** SF Pro on Apple devices, Segoe/Roboto elsewhere.
- **Tracking varies with size:** large titles at −0.025em, body at −0.009em, small caps labels slightly loose.
- **Numbers** use tabular figures, so columns line up.

## Shape and depth
- **Cards:** 22px corners (18px on phones), no borders, separated by spacing.
- **Lists and tables:** grouped, with hairline rows.
- **Frosted chrome:** the top bar on desktop and the tab bar on phones use 24px blur at 180% saturation, so content scrolls underneath. Both become solid under *Reduce Transparency*.

## Controls
- **Segmented control:** an iOS track with a thumb that glides between options on a spring (`layoutId`). The lookahead option is red, with a WRONG tag.
- **Switches:** iOS 51×31, green when on, with a spring-driven knob.
- **Buttons:** 44px tall, filled blue, with a scale(0.97) press on pointer-down.
- **Chips:** pills, blue when selected.

## Motion
- **Springs:** critically damped by default (`bounce 0, duration 0.3–0.5`).
- **Entrances:** cards fade in and rise 14–16px the first time they appear, cascading across each row of three.
- **Navigation pill:** glides between tabs.
- **Phone settings sheet:** slides up with a slight bounce (0.12). Drag it by the grabber or header to move it 1:1. On release it closes or snaps back depending on where momentum would carry it (Apple's projection with d = 0.998). It rubber-bands at the top edge and closes with Escape or a tap on the backdrop.
- **Accessibility:** `MotionConfig reducedMotion="user"` turns every motion into a fade when the OS asks for less motion.

## Layout
- **Desktop backtester:** a settings card (two rows), then a summary card (~390px) beside the price chart. Below that, charts in rows of three, then the statistics and calendar cards, then the trade log.
- **Phones:** the settings collapse to a one-line summary with an *Edit* button that opens the sheet. Everything stacks into one column, and the bottom tab bar replaces the top navigation.
- **Read pages:** a blue kicker, a large title and an intro, then a sticky grouped table of contents beside the content. KPI cards come in rows of four (two on phones).
