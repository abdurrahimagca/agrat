# Design system

_Draft v0. Tokens live in [`packages/tokens/tokens.css`](../packages/tokens/tokens.css). Open [`design/system.html`](design/system.html) to see the system in light and dark._

## Rules

These are hard rules. A design or PR that breaks one needs an explicit exception.

1. **No explanatory text in the UI.** The interface shows state, not sentences about it. No hints like "Hide annotations to see the original", no "X selected" sentences and no onboarding copy inside screens. If something needs explaining, the design is wrong.
2. **No dots in titles.** Titles, headings, labels and buttons don't end with a period and don't use `·` separators. File names keep their real extensions (`Acoustics.pdf`). Join metadata with a comma or show it as separate elements.
3. **No eyebrow labels.** No small uppercase, letter-spaced or numbered labels (`01 SPACES`) above headings.
4. **No gradients.** That includes background patterns built from `radial-gradient`/`linear-gradient`. Use flat fills only.
5. **Tokens only.** Every margin, padding, gap, offset, font size and line height comes from `tokens.css`. No raw `px` or `em` values in components.
6. **Documents are the reader's.** Inside a document, the font, sizes, spacing and colors come from the reading settings and not from tokens. Everything around it follows these rules.
7. **No rows of text buttons.** Toolbars and headers use icon buttons, and what's used less often goes into a menu. Text is for menu items, choices and the one main action of a message.
8. **No tiny text or controls.** The smallest text is 14px (`--text-meta`), and only for metadata like anchors, counters and timestamps. Body and buttons are 16px. Anything clickable is at least 40px tall (`--control-h`). Going smaller needs a written reason.

## Direction

Feels like a printed notebook. It uses neutral graphite paper, near-black ink and almost no color. User documents bring the color, and the app stays out of the way. Structure comes from type size and weight, not from boxes or shadows. Icons are for actions, never decoration.

## Typography

**Geist** is the only typeface (sans, OFL, bundled with the app).

| Token | Size / weight / tracking | Use |
|---|---|---|
| `--text-h1` | 64 / 500 / -0.03em | Hero |
| `--text-h2` | 40 / 500 / -0.03em | Page and file titles |
| `--text-h3` | 28 / 500 / -0.02em | Quotes, card titles |
| `--text-read` | 22 / 400 / -0.01em | Reading text in sheets, max width `--measure` (640px) |
| `--text-lead` | 18 / 600 | Group headings in sidebars |
| `--text-body` | 16 / 400 | UI, buttons, tree, comments |
| `--text-meta` | 14 / 400, `--ink-3`, tabular numbers | Metadata only |

Line heights come from `--leading-tight` (1.1, headings), `--leading-snug` (1.3, meta and small headings) and `--leading-body` (1.5, text).

History (2026-12-20): we tried Iosevka (hard to read), then Newsreader + Geist + Geist Mono, and settled on a single sans.

## Color: graphite, light and dark

Dark follows `prefers-color-scheme` unless the user picks one with `data-theme="light|dark"`. Both modes use the same token names. We tried coffee and sage palettes on 2026-12-20 and dropped them.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--paper` | `#f8f8f5` | `#151514` | App background |
| `--panel` | `#efefea` | `#1c1c1a` | Sidebars |
| `--sheet` | `#ffffff` | `#222220` | Documents, cards |
| `--canvas` | `#f1f1ec` | `#191917` | Area around a document |
| `--ink` | `#1c1c1a` | `#ededea` | Primary text, filled buttons, pen strokes |
| `--ink-2` | `#55554f` | `#b5b5ae` | Secondary text |
| `--ink-3` | `#6a6a64` | `#94948d` | Metadata (≥ 4.5:1 on every surface) |
| `--rule` | `#d9d9d2` | `#363632` | Dividers, tree guides, outlines |
| `--accent` | `#8a8a82` | `#7a7a73` | Non-text marks only |
| `--highlight` | `#ece3c8` | `#4b4430` | Text highlight |
| `--focus` | `#1c1c1a` | `#ededea` | Focus ring, 2px with 2px offset |
| `--on-ink` | `#ffffff` | `#151514` | Text on `--ink` fills |

In light mode, sheets get a faint shadow. In dark mode they get a 1px outline instead, because shadows don't show on dark surfaces.

## Spacing

The 4px base gives `--s-1` to `--s-9`: `4, 8, 12, 16, 24, 32, 40, 48, 64`. Nothing else is allowed.

## Layout

- Three zones: **sidebar** (`--sidebar-w`, 360px), **editor**, and an optional **margin** for comments and backlinks (`--comment-w`, 280px).
- Corners are square, except controls, which use `--radius` (4px).
- The canvas around a document is a flat fill (`--canvas`) with no pattern.

## Components

See them in [`design/system.html`](design/system.html).

- **Button**: primary (ink fill), outline, plain, focus and disabled. 16px text, 40px minimum height, `--s-4` horizontal padding.
- **Icon button**: a 40px square with a [Lucide](https://lucide.dev) icon (`--icon`, 20px, 1.5 stroke). Its label shows as a tooltip and is what screen readers say.
- **Menu**: a semibold button with a chevron, or an icon button, that opens a list on `--sheet` with a 1px `--rule` border. The chosen item has a check mark. Actions have an icon and sit below a rule.
- **Toolbar**: a few icon buttons and a More menu for the rest. The active button is pressed (ink fill).
- **Tabs**: a row of icon buttons that splits a long panel into groups, with the open group's name as its heading.
- **Choice**: a label with a row of buttons on the same line, one of them pressed.
- **Slider**: a label, a range input and its value as meta, on one line.
- **Panel**: `--sidebar-w` wide on `--panel`, at the right of the document. One is open at a time.
- **Title**: an h2 with metadata such as `5 / 10` right-aligned on the same baseline.
- **Tree**: 16px items with 1px `--rule` guides. The active item is semibold and underlined.
- **Sheet on canvas**: a document on the canvas. Comments sit beside it, or wrap below it when there isn't room.
- **Comment**: a meta line (`Line 24`) with the body text below it.
- **Quote card**: the source file as meta, an h3 quote, and an underlined source link (`Acoustics.pdf, page 5, line 24`).

## Voice

Short and plain. Labels name things and buttons name actions. Lowercase is fine in the brand name only.
