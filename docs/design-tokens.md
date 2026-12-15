# Design tokens — learner reader (Option C · Studio)

Picked 2026-11-17 from `design/option-c.html`. Scope: learner packet page `/p/[slug]` only (the `.learner` scope in `app/globals.css`). Admin stays navy + tangerine.

## Colour

| Token | Light | Dark |
|---|---|---|
| bg | #F6F8F7 | #0A1210 |
| surface | #FFFFFF | #101C18 |
| fg | #10201A | #E5F2EC |
| muted | #58695F | #8CA399 |
| line | #DDE6E1 | #1F322B |
| accent | #0B7A55 | #34D399 |
| accent-ink (text on accent) | #FFFFFF | #052018 |
| accent-soft | #DDF3E8 | #12372B |
| warn (eyebrow, stars) | #A85A00 | #F2A64B |

## Type

- Display/body: Manrope 400/500/600/700/800 (already loaded app-wide in `app/layout.tsx`).
- Mono (numbers, topic tags, code): DM Mono 400/500 (already loaded; chosen over JetBrains Mono to avoid a new font file).
- Scale: h1 clamp(24px, 3.4vw, 34px)/1.15 800 · h2 26px/1.25 800 · kit prose 17px/1.75 · question text 16.5px/1.6 500 · meta 13px · eyebrow/labels 11px uppercase +0.14em.
- Kit prose width ≤ 760px; question column ≤ 760px.

## Layout

- Container 1280px. Grid: rail 240px | content (min 0) | context panel 220px, gap 32px.
- ≤1060px: context panel hidden. ≤760px: single column, rail becomes a horizontal scroll tab row.
- Radius: 6px controls, 8–10px panels. Rows separated by 1px `line`, not boxed cards.
- Fixed 3px reading-progress bar at top (accent).

## Components

- Buttons: primary (accent fill), secondary (surface + line border), ghost; disabled 50% + spinner while busy.
- Progress ring (22px conic) per section, mono count on the right.
- Topic tag: mono 11px, accent-soft fill, 4px radius.
- Loaders: 20px spinner, skeleton shimmer; both stop under `prefers-reduced-motion`.
- Theme: follows system, manual toggle, persisted, no flash (existing `theme-provider`).

---

# Mobile restructure — Direction 3 · Warm Paper + Forest (picked 2026-12-15)

Source: `design/mobile-v2-direction-3.html`. Scope: learner packet page `/p/[slug]`, **phone layout only (< `md`)**; desktop keeps the Option C layout above.

## Structure (phone)
- Top bar: logo + one account menu (theme toggle, sign out). The Vault is no longer in the bar.
- Title block: title + one meta line ("3 rounds · 94 questions · 2–5 yrs"); no eyebrow, no repeated role.
- Vault card on the first screen (below the title), plus a one-row Vault shortcut at the bottom of the sections sheet.
- Sticky section switcher: ‹ [Current · "Round 1 of 3" ▾] ›. Tapping the middle opens the sections sheet (Prepare / Rounds / More, progress ring or check per round).
- Order when present: Prep Kit ("Start here") → Rounds → Add-ons. The Prep Kit row and its group heading are omitted when the packet has no kit.
- End of each round: pager — ← previous · "Next: <section> →" (primary).
- Share-feedback button unchanged.

## Colour (hex; all text/button pairs ≥ 4.5:1, lowest ≈ 5.5:1 light / 7.2:1 dark)

| Token | Light | Dark |
|---|---|---|
| bg | #FAF7F1 | #0F1512 |
| surface | #FFFFFF | #17201B |
| subtle | #F0EBDF | #1F2B24 |
| fg | #1F2A24 | #EEF3EE |
| muted | #5B675F | #9DAEA2 |
| line | #E3DDCF | #2A3A30 |
| primary | #166534 | #4ADE80 |
| primary-fg | #FFFFFF | #052E16 |
| accent (tag, small CTA) | #C2410C | #FB923C |
| accent-fg | #FFFFFF | #2A1200 |
| vault card bg | #14532D | #1C3B29 |
| vault card fg | #F3F0E6 | #EEF3EE |

## Vault card (≈20% shorter than the first draft)
- Radius 12px, padding 10px 12px. Label 11px/1.1 caps +0.14em; headline 16px/1.2 800 ("500+ companies × roles"); sub 12px/1.25 ("Questions, assignments and prep material"); button 32px high, 13px 800, radius 9px, margin-top 8px. Height ≈ 110px (was ≈ 138px). Width is the content width.

## Components
- Switcher: 48px controls, radius 12px; arrows disabled at the ends.
- Sheet: radius 20px top, 11–12px row padding, current row tinted 13% primary + 1.5px inset ring; "Start here" tag uses the accent colours.
- Pager buttons 50px, radius 12px.

Note: in the app, Add-ons sits in the Prepare group (Prep Kit, Add-ons) before Rounds, unlike the mock.
