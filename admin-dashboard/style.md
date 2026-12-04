# Sangyaan Style Guide

How the Delito admin panel looks and behaves. It follows the way Apple designs
apple.com and its own apps (Human Interface Guidelines), with **Delito green
`#187427`** — the colour of the logo, the landing site and the customer app —
as the one accent colour.

Everything here lives in `src/app/globals.css` as CSS variables and shared
classes. Use those instead of hard-coded values in new code.

---

## 1. Principles

These come from how Apple builds its interfaces.

1. **Content first, chrome second.** Bars, borders and backgrounds stay quiet
   so the numbers, orders and people stand out. No heavy gradients, glows or
   coloured borders around cards.
2. **One accent colour.** Delito green means "you can tap this" or "this is
   selected". Don't also use it for plain decoration, and don't introduce a
   second accent for actions. Orange is no longer a brand colour: it only
   means "waiting / needs attention".
3. **Colour is never the only signal.** A status always has a word or an icon
   next to its colour (Apple HIG, "Inclusive color").
4. **Hierarchy comes from type, not boxes.** Size, weight and grey levels
   separate a title from its details before any line or card does.
5. **Generous, consistent spacing** on an 8-point grid.
6. **Every control is easy to hit.** At least 44 × 44 px on touch screens
   (Apple's minimum tap target).
7. **Motion is short and physical.** Things ease in and out; nothing bounces
   for attention. Motion is turned off when the user asks for reduced motion.
8. **Light and dark are both first-class.** Every colour token has a dark
   value. Never use `bg-white` or `text-gray-900` in new code; use the tokens.

---

## 2. Colour

### Brand — Delito green

| Token | Light | Dark | Use |
|---|---|---|---|
| `--primary` | `#187427` | `#2E9B4A` | Primary buttons, links, selection, focus, chart lines |
| `--primary-hover` | `#13601F` | `#38AD55` | Hover / pressed primary |
| `--primary-deep` | `#0E3F18` | — | Rare deep-green accents (logo green) |
| `--primary-soft` | green at 10% | green at 18% | Tinted backgrounds (selected rows, chips) |
| `--on-primary` | `#FFFFFF` | `#FFFFFF` | Text on a green fill (5.9 : 1 in light mode) |
| `--brand-yellow` | `#FFCC00` | `#FFCC00` | Small highlights only ("New" tags) — never text on white |

The dark-mode green is brighter so text and chart lines stay readable on
black. Pages that hard-code `#187427` are brightened automatically in dark
mode by a rule at the end of `globals.css`.

Why green and not the old orange: it is the brand (logo, website, app);
white text on orange was 3.5 : 1, below the 4.5 : 1 minimum; and an orange
button sat too close to the orange "pending" and red "cancelled" statuses.

### Neutrals (Apple greys)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--background` | `#F5F5F7` | `#000000` | Page background (Apple's pale grey) |
| `--surface` | `#FFFFFF` | `#1C1C1E` | Cards, sheets, menus |
| `--surface-hover` | `#F2F2F7` | `#2C2C2E` | Hover rows, inner tiles inside a card |
| `--surface-elevated` | `#FFFFFF` | `#2C2C2E` | Menus and popovers on top of cards |
| `--foreground` | `#1D1D1F` | `#F5F5F7` | Primary text |
| `--foreground-secondary` | `#6E6E73` | `#98989D` | Labels, captions, metadata |
| `--foreground-tertiary` | `#86868B` | `#6E6E73` | Placeholders, disabled text |
| `--border` | `#E5E5EA` | `#38383A` | Dividers, table lines |
| `--border-strong` | `#D2D2D7` | `#48484A` | Input outlines |
| `--fill` | grey at 12% | grey at 24% | Secondary buttons, segmented control track |

### Status (kept from the existing theme)

| Token | Value | Meaning |
|---|---|---|
| `--accent-success` | `#10B981` | Delivered, approved, online, money in (emerald — lighter and bluer than the brand green) |
| `--accent-warning` | `#F59E0B` | Pending, needs attention (orange family) |
| `--accent-error` | `#E9190C` | Cancelled, rejected, failed, money out |
| `--accent-info` | `#3B82F6` | In progress (accepted, out for delivery), neutral information |

In a chart or pie with several categories, never put the brand green next to
the emerald success green — use blue for the next category.

Status colours appear as **tinted capsules** (`.badge-*`): coloured text on a
10–15% tint of the same colour, never as a solid block behind body text.

---

## 3. Typography

**Font:** the system font first, so Mac, iPhone and iPad users get
San Francisco, which is what apple.com uses. Everyone else gets **Inter**, the
closest free match, which the app already loads.

```css
font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display",
             var(--font-inter), "Inter", "Segoe UI", Roboto, sans-serif;
```

Apple tightens letter spacing as text gets bigger. We do the same.

| Role | Size | Weight | Tracking | Class / where |
|---|---|---|---|---|
| Large title | 32px (28px phone) | 700 | -0.025em | `.page-title` |
| Title 2 | 22px | 700 | -0.02em | `.section-title`, card hero numbers |
| Title 3 | 19px | 600 | -0.015em | `.modal-title` |
| Headline | 15px | 600 | -0.01em | Card titles, list row titles |
| Body | 15px | 400 | -0.01em | Default text |
| Subhead | 13px | 400–500 | -0.005em | `.page-subtitle`, secondary lines |
| Caption | 12px | 500 | 0 | Table headers, badges, footnotes |
| Footnote | 11px | 600 | 0.02em | Sidebar group captions |

Rules:

- **600 is the emphasis weight**; 700 only for titles and key numbers.
- No ALL-CAPS headings. Table headers and labels use sentence case in grey.
- Numbers in tables and stat tiles use `font-variant-numeric: tabular-nums`
  so columns line up.

---

## 4. Spacing & layout

8-point grid: `4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48`.

| Thing | Desktop | Phone |
|---|---|---|
| Page padding | 32px top, 40px sides | 16px (+ safe area) |
| Max content width | 1440px, centred | full width |
| Gap between sections | 32px | 24px |
| Gap between cards | 16px | 12px |
| Card padding | 20px | 16px |

Breakpoints match apple.com's ranges: **phone < 768px**, **tablet 768–1023px**,
**desktop ≥ 1024px**.

---

## 5. Shape & depth

| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 8px | Small chips, segmented control segments |
| `--radius` | 12px | Inputs, inner tiles, menu items |
| `--radius-lg` | 16px | Small cards |
| `--radius-xl` | 18px | Cards (`.glass-card`) — the apple.com card radius |
| `--radius-2xl` | 24px | Sheets / modals |
| `--radius-pill` | 980px | Buttons, badges, search fields |

Depth is mostly **colour stepping** (grey page → white card), not shadow.
Shadows are soft and short:

- `--shadow-card`: barely there, just separates a white card from grey.
- `--shadow-md`: menus, popovers.
- `--shadow-lg`: sheets and dialogs.

In dark mode cards get no shadow; the lighter `#1C1C1E` surface does the work.

**Materials (frosted glass):** only for things that float over scrolling
content: the top bar, the phone tab bar, the sidebar, menus. Recipe:
`background: var(--material); backdrop-filter: saturate(180%) blur(20px);`
Cards are solid, never frosted.

---

## 6. Components

### Buttons — `.btn`
Capsule shape, 36px tall (44px on phones), 600 weight, pressed state scales to 97%.

| Class | Look | Use for |
|---|---|---|
| `.btn-primary` | Solid orange, white text | The one main action on a screen or sheet |
| `.btn-outline` | Grey fill, dark text | Secondary actions (Export, Filter, Cancel) |
| `.btn-ghost` | Text only, fill on hover | Low-emphasis actions, icon buttons |
| `.btn-success` / `.btn-danger` | Solid green / red | Approve / reject, delete |
| `.btn-sm` | 30px tall | Inside tables and dense rows |
| `.btn-icon-sm` | 32px circle | Close, edit, more |

One `.btn-primary` per view. Destructive actions are red and ask for
confirmation.

### Cards — `.glass-card`, `.card`, `.stat-card-premium`
White, 18px radius, hairline edge, soft card shadow. Hover does not lift or
glow: cards are containers, not buttons.

### Stat tiles
Grey caption on top, big tabular number below (28px/700), optional small
coloured icon in a rounded square on the right. Two per row on phones.

### Badges — `.badge` + `.badge-approved | -pending | -rejected | -active | -info`
Tinted capsules, 12px/600, sentence case.

### Inputs — `.input`, `.input-control`
44px tall, 12px radius, 1px `--border-strong` outline, white (or `#1C1C1E`)
fill. Focus: orange outline plus a 4px soft orange ring. 16px text on phones so
iOS Safari doesn't zoom.

### Segmented control — `.tab-bar` + `.tab-button`
Grey track, the selected segment is a white raised pill. Use for switching
views of the same data (Overview / By rate / Invoices…).

### Charts — `src/components/charts`
Apple Stocks / Screen Time style: a headline (kicker, big total, average or
change vs the previous period), one series in brand green with a soft fill or
bars, a dashed average line, y-axis on the right, light horizontal grid only,
and a hover card (`ChartHoverCard`). Show one metric at a time and let a
segmented control switch it, rather than stacking colours. Use real calendar
days, including days with zero.

### Tables — `.table-premium` inside `.table-scroll`
No zebra stripes, no uppercase headers. 12px grey sentence-case header,
hairline row separators, soft grey hover. Wide tables scroll sideways inside
`.table-scroll` instead of squashing.

### Sheets & dialogs — `.modal-overlay` > `.modal-content`
Desktop: centred card, 24px radius, scale-and-fade in.
Phone: a **bottom sheet** with a grabber handle, full width, rounded top
corners, slides up.

### Menus & popovers — `.dropdown-menu`, `.dropdown-panel`, `.topbar-menu`
Frosted material, 14px radius, 6px inset rows with 8px radius.

### Empty states — `.empty-state`
Grey circle icon, one-line title, one-line helpful hint, optional button.

---

## 7. Navigation

- **Desktop sidebar** (like iPadOS / macOS Settings): frosted, each section
  has a coloured rounded-square icon with a white glyph. The selected page is
  a solid orange row with white text. Groups collapse; the open groups are
  remembered.
- **Top bar** (like apple.com's global nav): 52px, frosted, a hairline
  appears once the page scrolls. Breadcrumb on the left, notifications,
  appearance and profile on the right.
- **Phones get an iOS tab bar** at the bottom: Home, Orders, Restaurants,
  Riders, More. "More" opens the full menu as a drawer. The tab bar respects
  the iPhone home-indicator safe area.

---

## 8. Motion

| Token | Value | Use |
|---|---|---|
| `--ease` | `cubic-bezier(0.25, 0.1, 0.25, 1)` | Hovers, colour changes |
| `--ease-out` | `cubic-bezier(0.32, 0.72, 0, 1)` | Sheets, drawers, menus (iOS sheet curve) |
| `--transition-fast` | 150ms | Hover, press |
| `--transition-normal` | 250ms | Menus, toggles |
| `--transition-slow` | 350ms | Sheets, drawers |

Press feedback = `transform: scale(0.97)`. No hover lifts, no spring
overshoot, no glow pulses.

---

## 9. Phone & responsive checklist

Use this for every new page.

- [ ] Nothing scrolls sideways except tables inside `.table-scroll`.
- [ ] Headers and toolbars wrap (`.page-header`, `.page-header-actions`).
- [ ] Every tappable thing is at least 44 × 44px.
- [ ] Inputs are 16px on phones.
- [ ] Grids drop to 1–2 columns under 768px.
- [ ] Dialogs become bottom sheets under 768px (automatic with `.modal-*`).
- [ ] Content clears the bottom tab bar and the iPhone home indicator
      (automatic inside the app shell).
- [ ] Checked in light **and** dark mode.

---

## 10. Do / Don't

**Do**
- Use the tokens (`var(--surface)`, `var(--foreground-secondary)`…).
- Keep green for actions and selection; orange only for "waiting".
- Let whitespace separate things before adding a line.
- Put the most important number first and biggest.

**Don't**
- Add gradients, glows or coloured top borders to cards.
- Use `translateY` hover lifts on cards.
- Use uppercase, widely tracked labels.
- Use more than one primary button in a view.
- Hard-code `#fff`, `bg-white`, `text-gray-*` (breaks dark mode).

---

### Sources

- Apple Human Interface Guidelines — Color, Layout, Typography, Buttons,
  Materials: https://developer.apple.com/design/human-interface-guidelines/
- Apple design tips (44 × 44pt minimum hit target):
  https://developer.apple.com/design/tips/
- apple.com stylesheets (SF Pro type scale, `#1d1d1f` text on `#f5f5f7`,
  44px global nav, capsule buttons).
