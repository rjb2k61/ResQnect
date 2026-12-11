# Design System: ResQnect

## Design Dials
- **Motion:** 3/10 — Subtle (`prefers-reduced-motion` respected)
- **Density:** 8/10 — Dense / Dashboard (8–32px spacing scale, compact operational tables)

## Pattern
- **Name:** App Shell (Sidebar + Filterable Data Table + Detail Panel)
- **Focus:** Internal disaster relief coordination workflow — optimized for scan speed, keyboard navigation, and live data density.
- **Color Strategy:** High-contrast dark neutral surfaces (`#0B1120` canvas, `#111827` rail, `#0E1223`/`#1E293B` cards), crisp 1px `#334155` borders, `#38BDF8` sky action accent, semantic status badges (`#EF4444` critical, `#F59E0B` high/warning, `#38BDF8` incoming, `#22C55E` sufficient/success).
- **Sections:** Left Rail Navigation + Top Command Bar (Resource Selector + Realtime Indicator + Reset Demo) > KPI Strip > Primary Data Table / Map / Workspace > Detail Panel.

## Style
- **Name:** Minimalism & Swiss Style (Dark Command Center)
- **Keywords:** Clean, functional, high contrast, grid-based, tabular numerals, SVG icons only (Lucide), zero emoji icons.

## Typography
- **Heading & Numeric Telemetry:** `Fira Code` (tabular-nums)
- **Body & Controls:** `Fira Sans`

## Pre-Delivery Checklist
- [x] Lucide SVG icons only (no emojis)
- [x] `cursor-pointer` on all clickable controls
- [x] Contrast >= 4.5:1 for body and status labels
- [x] Visible `:focus-visible` outlines for keyboard navigation
- [x] `prefers-reduced-motion` respected
- [x] Responsive across 375px, 768px, 1024px, 1440px
- [x] Never rely on color alone for status (pair icons + text badges)
