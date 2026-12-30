# Design system: type, controls, layout, dialogs and spacing

How RecipePrinter's screens adapt to the window, and the shared pieces new UI is
built from. `scripts/design-system-audit.mjs` (run by `npm run verify`) enforces
the parts marked **checked**; the rest is the rule to follow. Colour has its own
page, [color-roles.md](color-roles.md). Copy follows [voice.md](voice.md).

## Layouts

Named, not numbered. `lib/breakpoints.json` is the one source; TypeScript reads it
through `lib/breakpoints.ts`, Tailwind as `compact:`, `expanded:` and `touch:`
variants, and print.css/globals.css spell the queries out by hand.
**Checked:** any `@media` with a device-size test must copy one of them exactly.

| Name | What it is |
|---|---|
| `compact` | The phone layout. Phones, the iPad mini and 11" iPads (by device size, either way up), and any window 820px or narrower. |
| `expanded` | The desktop layout: computers over 820px, and 13" iPads. |
| `expandedNarrow` | The desktop layout in a window under 1120px, **by width alone**. /print's settings panel stops being a column and slides over the page (below). |
| `expandedTouch` | The desktop layout on a touch screen (a 13" iPad). |
| `touch` | Any touch screen. Tap areas follow this, never the width. |

Settled (Amelia): the phone/desktop switch for tablets goes by device size,
not rotation. A new rule should go by available width, like `expandedNarrow`,
and never name a device.

Tailwind's own `sm:` (640px) and `lg:` (1024px) are for content that reflows
(a grid going from one column to two), not for layouts.

## Type

One scale of named steps, `--cp-fs-*` in globals.css, `text-cp-*` in Tailwind.
Pick the step by what the text does, not by the page it's on. The reading steps
grow about a pixel on the `compact` layout; the titles grow with the window.

| Step | Desktop | Phone layout | For |
|---|---|---|---|
| `label` | 12 | 13 | Tags, uppercase labels, a badge |
| `caption` | 13 | 14 | Fine print, menu rows, helper text |
| `small` | 14 | 15 | Secondary text, small buttons |
| `body` | 15 | 16 | Text, buttons, fields. 16 on a phone, so iOS never zooms a field |
| `body-lg` | 17 | 17 | A page's opening paragraph, articles |
| `h2` | 18 | 18 | A heading inside a page, a card's title |
| `dialog-title` | 20 | 20 | A dialog's title, through `.dialog-title` |
| `emphasis` | 24 | 22 | A price, an offer, a feature's heading |
| `page-title` | 32 | 24 | The title of an app page: Projects, Settings, Partner |
| `section-title` | 36 | 26 | A section of a marketing page |
| `display` | 48 | 34 | A marketing page's h1 |

**Page titles and marketing section headings are two tokens on purpose**
(2026-12-30). An app title names a list and gets out of its way; a section
heading is read while scrolling past, under a display h1. They were one size by
accident, and sharing a token would make each wait on the other.

Four weights: `--cp-fw-regular` 400, `-medium` 600, `-bold` 700, `-display` 800
(`font-normal`, `font-semibold`, `font-bold`, `font-extrabold`).

The scale is for the app. **Printed cards and cookbook pages have their own
sizes and never read it**, so changing a step can't change what prints.

**Checked:** no `text-cp-*` that isn't a step (Tailwind emits nothing for one),
no other weight, no UI type or control token inside printed artwork.

## Controls

Size and colour are separate choices. Any size takes any colour, and two buttons
side by side are the same size whatever their colours.

| | Desktop | Phone layout | For |
|---|---|---|---|
| `.btn-large` | 44 | 44 | The action a page or dialog is for. Beside it, a secondary is large too |
| `.btn` | 36 | 40 | Everything else |
| `.btn-compact`, `.btn-header` | 32 | 36 | Toolbars, rows, bars, inside a card |
| `.field` | 44 | 48 | Text fields and selects |
| `.btn-toggle` | 40 | 44 | A choice that decides the form under it (Link, Photo, Text, Apps) |
| `.segmented-control` | its text | its text | Switches what's shown, and stays small |
| `.cp-menu__item` | 36 | 44 | A row in a menu |
| Dropdown in a settings row | 28 | 36 | `--cp-control-h-inline`, the workspace panel only |

- Sizes aren't rationed. A screen has as many large buttons as it has main
  actions, and one in the workspace is usually none: the page is the focus
  there, so its Print button is the standard size.
- **Tabs aren't one height.** The importer's choice is large because it's the
  form's first question. Settings tabs and Monthly/Annual sit in a tight bar or
  a card and are compact. The homepage's tabs are navigation, underlined.
- A full-width button is as wide as the fields above it, so their edges line up.
- Sign-in sets its own 40px for buttons and fields (Amelia, 2026-12-30), by
  setting the tokens on its column. A screen with a reason does it that way,
  never by giving one button a height.

**Checked:** heights written in px on a button, field, tab or menu row are
counted per file and only go down (`heightLiteralLimits`).

## Page gutters

16px on a phone, 20px from 640px. /print keeps its own 12px. Approved
2026-12-13.

## /print's settings panel

- Wide desktop window (1120px and up): a column beside the page, resizable, and
  hidden with the rail by the corner button.
- `expandedNarrow` (821 to 1119px): no column. The page takes the room, and the
  same corner button slides the settings over the page's right side, 340px wide
  at most. It closes with the button, Escape, or a press outside it. Anything
  that reveals the settings (the photo-style tip) opens it. Code:
  `app/print/features/config/useSettingsOverlay.ts`, print.css "Settings over
  the page".
- `compact`: settings are bottom sheets from the phone toolbar. Themes is a
  full-height sheet, two themes to a row; picking one closes it, so the page
  shows the new theme.

## Dialogs

Every modal goes through `components/Dialog.tsx` (focus trap, Escape, Back,
scroll lock). A new dialog's look is the shared sheet in globals.css:

- `className="sheet-scrim"` for the backdrop.
- `panelClassName="sheet sheet--sm"` or `"sheet sheet--lg"` for the panel:
  - `sheet--sm`, 420px: one decision (welcome, a short choice or form).
  - `sheet--md`, 720px: a whole recipe to fill in, ingredients beside steps
    (a contributor checking theirs).
  - `sheet--lg`, 800px: plans side by side, or words beside a picture. Its
    padding grows with the window (`--cp-dialog-pad-wide`, 20 to 32px), so a
    wide panel doesn't read as a small dialog with margins.
  - `sheet--full`, the whole window: making something with its preview beside it
    (the Collect recipes page). A phone shows one side at a time, with an Edit /
    Preview switch. Not for a form that has nothing to preview.
- `sheet--split` adds a picture beside the words from 640px (the words side pads
  and scrolls itself).
- On a phone (below 640px) every sheet is a bottom sheet: full width, slides up,
  stops at 92% of the screen and scrolls inside, clear of the home indicator. On
  a 640px-plus window, including the 11" iPad, it's a centred card.
- `sheet__footer` (optional): wrap the dialog's buttons in it when the content
  above can be longer than a phone screen. It pins them to the bottom of
  whatever scrolls, in the card's own fill, with no line and no shadow, like the
  library picker's pinned Add. Used by the Pro upgrade and Make a cookbook.

**Sign-in is a full page**, the one dialog that is (Amelia, 2026-12-29):
`CookPilotLoginDialog` covers the window with a single 360px column, centred on
the page with everything in it left-aligned, phones included (`.sign-in-screen`
in globals.css). It is still a `Dialog` and not a route, so
the page underneath keeps its place. Its buttons and fields
are 40px tall. It has no X: Back is in
the top left corner and goes back one step. Each step has its own heading, and
past the first one the email sits under it with Change. From 1024px the form takes the left half and a picture
of recipe cards in our themes the right; narrower than that there is no picture.

**The title** is `.dialog-title`, 20px, the same in every dialog, sheet and drawer.
`.dialog-title--offer` is a step up, for a dialog that sells something. **Checked.**

**The close X** is `.icon-close-btn`, a bare soft-ink X on the panel's white. Over
a picture, add `icon-close-btn--soft`: a faint white circle with a full-ink X.
`lib/closeButtonContrast.test.ts` holds every X's circle to 3:1 over any photo.

**Not on the sheet yet:** about fifteen older dialogs (confirmations, rename,
the gift pages, the image picker, the add-recipe and found-recipes lists, the
book designer) are centred cards of their own making, mostly a repeated
`max-w-md` card. They stay centred on a phone, which is fine for a short
confirmation. Don't copy them. Moving one onto the sheet changes how it opens
on a phone, so it's a design decision per dialog, not a cleanup.

**Checked:** a new dialog panel must be a `sheet`; the older ones are frozen in
the audit (`preSheetPanels`), a count per file that can only go down. A `sheet`
panel must name `sheet--sm`, `sheet--md`, `sheet--lg` or `sheet--full` and may not set its own `sm:max-w-*`. A panel built from `panel--modal` or `mobile-sheet-panel`
by hand fails, except the one listed in the audit with its reason: the
feedback form (full screen on a phone).

### Density in upgrade, purchase and onboarding dialogs

What makes these read well is proportion, not only consistent classes:

- One decision per dialog. The main action is the largest thing after the
  title, and on a phone it never scrolls out of sight (`sheet__footer`).
- Pick the size by the content, not the page: two plans side by side or a
  picture need `sheet--lg`; a form with whole recipes in it, `sheet--md`; anything else is `sheet--sm`. A one-column dialog
  at 800px makes long lines and a lot of empty panel.
- In a `sheet--split`, the picture serves the words. If the words side is
  cramped (small type, wrapping titles) while the picture side has empty
  space, give the words more of the width rather than shrinking the type.
- Text sizes come from the `--cp-fs-*` scale (**checked**). Plan lists and fine
  print use the small sizes on purpose; titles and prices don't shrink to fit.

## Disabled controls

Buttons and other controls stay pressable. A press that can't do its job yet
says why, where the cook is looking, and points at the next step (Amelia,
2026-12-21):

- **Missing input** (an empty name, a code, an unanswered question): the press
  shows a `.field-error` under the field or question and moves focus there.
  Forms are `noValidate`; never the browser's own bubble.
- **Nothing to act on** (nothing ticked, an empty deck): the press says what to
  tick, or opens the step that fixes it (Print on an empty deck opens Add
  recipe).
- **A limit** (a full collage): the press says what the limit is and how to make
  room.

Disable only while something is **in flight**: a purchase, checkout, save,
sign-in or a file being made, where a second press would do it twice. Show a
spinner or "Opening…" with it. Three other cases may stay disabled because a
press has nothing useful to say: undo and redo with nothing to undo, the ends
of a range or pager (zoom at its limit, Move chapter up on the first chapter),
and a rule that protects the cook's work (Replace can't empty a recipe, and the
row says so). A countdown that names its wait ("Send a new code in 12s") is
fine too.

Never a control that is always disabled (show a label instead), and never a
reason that only a hover tooltip gives: phones have no hover. An option that's
never available is left out, not shown disabled.

## Spacing

The scale is `--cp-space-1…7`: 4, 8, 12, 16, 20, 24 and 32px (`p-cp-N`, `gap-cp-N`
in Tailwind).

- Space **between separate things** (rows, groups, cards, sections, a dialog's
  padding) is on the scale.
- Space **inside one control** (an icon and its label, a chip's padding, a
  badge) may be smaller and off the scale (2, 3, 5 or 6px): it's optical
  tuning of that control, not layout.
- Never under `@media print`, a card, `@page`, `.recipe-spread` or
  `.recipe-page-deck`: printed artwork has its own measurements.

**Checked:** padding and gap written in px in application CSS are counted per
file and can only go down (`spacingLiteralLimits`). Convert one and the audit
asks you to lower the limit.

## Tap areas

44px on touch (`touch`, whatever the layout), and neighbours' tap areas never
overlap. Drawn controls keep their size; the tap area grows around them. Shared
controls have it built in; a lone text link or glyph takes `.tap-area`, and a
row of links takes `.link-row`. A link inside a sentence is left alone.
`e2e/touch-targets.spec.ts` checks it.

## Toolbars

One row, never wrapped and never scrolled sideways. When the controls don't
fit the room on screen (a phone, a narrow window, browser or pinch zoom), the
lowest-priority ones move into a More menu at the bar's end, as many as it
takes, chosen from measured widths so a wide screen never sees More. Controls
keep their touch size; the bar loses controls, not size.

- Page toolbar: `PageToolbar`, priorities on each `PageToolbarItem`.
- Text toolbar (the line being edited): `TextBar` in `TextFieldToolbar`,
  priorities in `PRIORITY`. Text size, then Body/Heading, then title case,
  bold and italic, the list, Add below, and Delete last.

## Surfaces

Flat: hairline borders separate things. Shadows only for what floats over
something else: dialogs, menus, toasts, sheets, the settings overlay, a dragged
item. **Checked:** shadows use `--cp-shadow-*` tokens.
