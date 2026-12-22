# Design system

_Draft v0. Tokens live in [`packages/tokens/tokens.css`](../packages/tokens/tokens.css). Open [`design/system.html`](design/system.html) to see the system in light and dark._

## Rules

These are hard rules. A design or PR that breaks one needs an explicit exception.

1. **No explanatory text in the UI.** The interface shows state, not sentences about it. No hints like "Hide annotations to see the original", no "X selected" sentences and no onboarding copy inside screens. If something needs explaining, the design is wrong.
2. **No dots in titles.** Titles, headings, labels and buttons don't end with a period and don't use `·` separators. The titles of files leave out the extension, in the header and in lists. The tooltip and downloads have the whole name (`Acoustics.pdf`). Join metadata with a comma or show it as separate elements.
3. **No eyebrow labels.** No small uppercase, letter-spaced or numbered labels (`01 SPACES`) above headings.
4. **No gradients.** That includes background patterns built from `radial-gradient`/`linear-gradient`. Use flat fills only.
5. **Tokens only.** Every margin, padding, gap, offset, font size and line height comes from `tokens.css`. No raw `px` or `em` values in components.
6. **Documents are the reader's.** Inside a document, the font, sizes, spacing and colors come from the reading settings and not from tokens. Everything around it follows these rules.
7. **No rows of text buttons.** Toolbars and headers use icon buttons, and what's used less often goes into a menu. A header has only what's used all the time, and everything else is in its More menu. Text is for menu items, choices and the one main action.
8. **No tiny text or controls.** The smallest text is 14px (`--text-meta`), and only for metadata like anchors, counters and timestamps. Body and buttons are 16px. Anything clickable is at least 40px tall (`--control-h`). Going smaller needs a written reason. There's one so far: the buttons in the floating bar are 36px (`--control-h-small`) with 16px icons, because the bar lies over the text and every pixel of it covers something.
9. **Orange is for four things.** The logo, the one main action (New on the home screen, Create), sliders and upload progress. States like selected, pressed and focused stay ink.

## Direction

Feels like a printed notebook. It uses neutral graphite paper, near-black ink and one color, the orange of the logo, in very few places. User documents bring the rest of the color, and the app stays out of the way. Structure comes from type size and weight, not from boxes or shadows. Icons are for actions, never decoration.

## Typography

**Geist** is the only typeface (sans, OFL, bundled with the app).

| Token | Size / weight / tracking | Use |
|---|---|---|
| `--text-h1` | 64 / 500 / -0.03em | Hero |
| `--text-h2` | 40 / 500 / -0.03em | Page titles, messages |
| `--text-h3` | 28 / 500 / -0.02em | Quotes, card titles |
| `--text-logo` | 24 / 600 / -0.03em | The name beside the logo, nothing else |
| `--text-read` | 22 / 400 / -0.01em | Reading text in sheets, max width `--measure` (640px) |
| `--text-lead` | 18 / 600 | Group headings in sidebars |
| `--text-body` | 16 / 400 | UI, buttons, tree, comments. File titles in the header are 16 / 500 |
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
| `--edge` | `#c4c4bc` | `#4a4a45` | Outlines that need to stand out: theme swatches, dialogs |
| `--hover` | `#e6e6e0` | `#2c2c29` | Under the pointer |
| `--active` | `#dcdcd5` | `#30302d` | The open file, the current chapter |
| `--accent` | `#8a8a82` | `#7a7a73` | Non-text marks only |
| `--highlight` | `#ece3c8` | `#4b4430` | Text highlight |
| `--focus` | `#1c1c1a` | `#ededea` | Focus ring, 2px with 2px offset |
| `--on-ink` | `#ffffff` | `#151514` | Text on `--ink` fills |
| `--brand` | `#fe5000` | `#fe5000` | The logo, main action, sliders, upload progress |
| `--on-brand` | `#1c1c1a` | `#1c1c1a` | Text on `--brand` fills. White would be too faint |
| `--brand-text` | `#b83a00` | `#fe5000` | Small orange text. The brand color is too light for it on light surfaces |

In light mode, sheets get a faint shadow. In dark mode they get a 1px outline instead, because shadows don't show on dark surfaces.

## Spacing

The 4px base gives `--s-1` to `--s-9`: `4, 8, 12, 16, 24, 32, 40, 48, 64`. Nothing else is allowed.

## Layout

- Three zones: **sidebar** (`--sidebar-w`, 296px), **editor**, and an optional **margin** for comments and backlinks (`--comment-w`, 280px).
- The sidebar has the logo and New at the top, the files, the uploads, and the space menu at the bottom. It can be collapsed, and then the header has the logo.
- An open file has a header (`--header-h`, 56px) and runs to every edge below it. In focus mode it fills the window, and the header comes over it when the pointer is at the top.
- Up to 800px wide, there's the sidebar or the open file, one at a time.
- Corners are square, except controls, which use `--radius` (4px).
- The area around a document is a flat fill (`--canvas`) with no pattern.

## Components

See them in [`design/system.html`](design/system.html).

- **Logo**: always the whole drawing, never cropped or simplified. 60px beside the name in the sidebar, 48px alone in the header. The favicon is the same drawing with a thicker line.
- **Button**: main (orange fill), primary (ink fill), outline, plain, focus and disabled. 16px text, 40px minimum height, `--s-4` horizontal padding. A screen has at most one main button, 44px high when it stands alone.
- **Icon button**: a 40px square with a [Lucide](https://lucide.dev) icon (`--icon`, 20px, 1.5 stroke). Its label shows as a tooltip and is what screen readers say.
- **Menu**: a semibold button with a chevron, or an icon button, that opens a list on `--sheet` with a 1px `--rule` border. The chosen item has a check mark. Actions have an icon, and a rule separates their groups.
- **Header**: the title and at most three icon buttons, the last of them a More menu. The active button is pressed (ink fill).
- **Floating bar**: over the bottom of a document, for its slider, page count and zoom. It's hidden until the pointer nears the bottom, the keyboard gets to it, or a tap on touch screens.
- **Dialog**: on `--sheet` with a 1px `--edge` border, over a dark `--scrim`. Only for what interrupts, like New.
- **Choice**: a label with a row of buttons on the same line, one of them pressed.
- **Tiles**: a choice where each option has a small line drawing above its name.
- **Select**: a label and the browser's own list, for more options than fit on a line.
- **Group**: a name with a chevron that opens the settings behind it. One is open at a time.
- **Slider**: a label, a range input and its value as meta, on one line.
- **Panel**: `--panel-w` wide (344px) on `--sheet` with a 1px border, floating at the top right of the document. One panel or menu is open at a time, and a click on the document closes it.
- **Upload**: the name, its state as meta, and a 2px progress line, at the bottom of the sidebar. A stopped one has Retry, which starts over.
- **Title**: an h2 with metadata such as `5 / 10` right-aligned on the same baseline.
- **Tree**: 16px items with 1px `--rule` guides. Areas and folders have a chevron, open and close with one click, and show their item count while closed. The open file is semibold on `--active`.
- **Sheet on canvas**: a document on the canvas. Comments sit beside it, or wrap below it when there isn't room.
- **Comment**: a meta line (`Line 24`) with the body text below it.
- **Quote card**: the source file as meta, an h3 quote, and an underlined source link (`Acoustics.pdf, page 5, line 24`).

## Voice

Short and plain. Labels name things and buttons name actions. Lowercase is fine in the brand name only.
