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
Pick the step by what the text does, and take one that's there: the sizes are
the product's look (Amelia, 2026-12-30: consistent, not different). A pass that
moved every step and button up was tried on staging that day and taken back.

Down a page, each level is no larger than the one it sits under:

| What it is | Step |
| --- | --- |
| App page title (Settings, Projects) | `cp-page-title` |
| Section heading on the page | `cp-h2` |
| An item's name inside a section (a project, a plan) | `cp-body`, extrabold or bold |
| A row's or group's heading inside a card | `cp-small`, bold |
| A fact (Active, $9.99, 6 left) | `cp-body`, bold, under a `cp-small` soft label |
| Explanation | `cp-small`, soft |

A price someone is choosing between is the one number that may be larger.

Weights in shared components are `--cp-fw-*`; 500 is the one literal allowed.

**Printed cards and cookbook pages have their own sizes and never read the
scale**, so a change to the app's type can't change what prints.

**Checked:** no `text-cp-*` that isn't a step (Tailwind emits nothing for one),
no page or section title size on anything but a heading,
no `--cp-fs-*`, weight or control height that no stylesheet defines, and no UI
type or button token inside printed artwork.

## Controls

`.btn` and `.btn-ghost` are 34px, `.btn-header` 32, `.btn-compact` 30, on a
phone and a computer alike. Colour is a separate choice. Two buttons side by
side are the same size. Sign-in sets its own 40px by setting `--cp-control-h` on
its column, which is how a screen with a reason does it.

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
- `compact`: settings are bottom sheets from the phone toolbar. A sheet whose
  settings change the page (Theme, two to a row, and Customize this theme;
  Layout; Size) stops halfway up, and the page shows whole above it on a darker
  ground, a full page zoomed out to fit, the top bar out of the way (Amelia, 2027-01-01). On 4×6 the
  sheet is taller, so one card shows and never the next (2027-01-02). Size is only as tall as its
  settings, with its page alone in the middle of the rest. Picks keep the
  sheet open (the pages shrink up into place as it opens and grow back as it closes, `movePagesFrom`), its lists open inside it, and the deck moves to a page with the
  changed font or photo when none is in sight (`showPartInPreview`). Its X or a
  press on the page closes it. Headings & fields, which are typed, and screens
  under 481px tall keep the full sheet, where picking a theme closes it. Code:
  print.css "The page over the settings", `components/print/usePagePreviewPress.ts`.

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
    (the Collect recipes page, which switches between its form and the recipes
    people sent). A phone shows one side at a time, on one switch. Not for a form
    that has nothing to preview.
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

**The title** is `.dialog-title`, the same in every dialog, sheet and drawer.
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
- **Nothing to act on** (nothing ticked, an empty deck, no photo chosen): the
  press opens the step that fixes it (Print on an empty deck opens Add recipe,
  "Scan my photo" opens the photo picker), or says what to tick.
- **A limit** (a full collage): the press says what the limit is and how to make
  room.

Disable only while something is **in flight**: a purchase, checkout, save,
sign-in or a file being made, where a second press would do it twice. Show a
spinner or "Opening…" with it. Four other cases may stay disabled because a
press has nothing useful to say: undo and redo with nothing to undo, Save with
nothing changed since the last one (the Collect recipes form; Amelia,
2026-12-31), the ends of a range or pager (zoom at its limit, Move chapter up on
the first chapter),
and a rule that protects the cook's work (Replace can't empty a recipe, and the
row says so). A countdown that names its wait ("Send a new code in 12s") is
fine too.

Never a control that is always disabled (show a label instead), and never a
reason that only a hover tooltip gives: phones have no hover. An option that's
never available is left out, not shown disabled.

## A press always lands

One press on a control that looks available does what it says, or says why it
can't, whatever else the page is doing at that moment. Presses were being lost
in six shared places (2026-12-30), never in a button's own code, so the rules
are about the shared pieces:

- **Menus** close through `useMenuDismiss` only, and only for a press outside,
  Escape, or losing their button. Pass the button as `trigger`: the menu moves
  with it, and a second press closes it. Never close on `scroll` or `resize`:
  the deck glides and a phone's keyboard closes on their own.
- **Nothing moves under a press.** The deck stops while a finger or mouse button
  is down in it, and finishes its glide afterwards (`useDeckScroller`). Move it
  only through that hook. A line left empty stays on the card until the press that
  leaves it is over (`lib/emptiedLinePress.ts`).
- Something that arrives after the page never pushes down what is already there. Its room is in the first paint, drawn
  as outlines, and it fades in over them (`components/SavedWorkWaiting.tsx`, `lib/savedWorkPlace.ts`).
- **A dialog a press opens** loads with `loadOnDemand` (or, if few visits open it,
  `next/dynamic` with `retryChunkLoad` and `loading: OpeningStatus`), so a dropped download is asked for again and a slow
  one says "Opening…". Never `catch` a load and carry on in silence.
- **Before the page is ready**, `lib/earlyPress.ts` holds a press on a button and
  makes it once React has the page. Use a real `<button>` (or `role="button"`,
  `role="tab"`) and it's covered. It is made once, and only if it's still what the
  person wants: pressing, typing or Escape since, another page, or a button that
  changed, went off or got covered all cancel it. A press that acts late is worse
  than one that's lost, so a new reason to doubt it cancels it too.
- **A press the page already answered still answers.** The second press on a
  button whose message is already showing takes the person to what it's about.
- **Already there isn't nothing.** Choosing the page, tab or item already
  selected still shows it, if something else is on screen (`bringBack`).
- **Nothing covers a control** it doesn't belong to. A hint or status that floats
  takes no presses (`pointer-events: none`) or stays clear of buttons.

**A tap that stops a scroll presses nothing**, and we leave it that way. After a
swipe the page coasts for about a second, and a tap then means "stop here".
Recorded in the iPhone simulator (iOS 18, 2026-12-30): Safari sends the page no
event at all for that tap, so there is nothing to answer, and the page is visibly
moving until its last 0.1 to 0.2 seconds; the first tap after it stops works.
Android Chrome does send the page those taps (recorded on GitHub's emulator, Chrome
124), and whatever it delivers is answered as usual.
Making presses there would mean ending the coast early, which breaks scrolling
and presses buttons people only meant to stop at. Don't add a workaround.

**Checked:** `e2e/press-lands.spec.ts` presses once, with a real pointer, at
each of those bad moments; `e2e/early-press.spec.ts` tries to make a remembered
press go wrong; `e2e/android` presses real Android Chrome (`docs/android-testing.md`). A test that needs a retry or a wait before a press
works has found a lost press: fix the press, don't add the wait. In production,
`press_unanswered` (`lib/pressWatch.ts`) counts the ones that got through: the
daily monitor goes red on them and `scripts/reliability-report.mjs` names the
controls ([reliability-monitoring.md](reliability-monitoring.md)). A new kind of
control that rightly changes nothing gets a case in `lib/pressWatch.test.ts`, or it
will be reported as broken.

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
controls have it built in; a lone text link or glyph takes `.tap-area`. A link
inside a sentence is left alone.
`e2e/touch-targets.spec.ts` checks it.

## Accessibility

`e2e/accessibility.spec.ts` runs axe (WCAG 2.2 AA) on the home page, a book, Organize and
Add recipes, on a computer and a phone. Fix what it finds; add to its known list only with
a roadmap row. A new screen of the workspace gets a line there.

- **Every control has a name of its own.** A button that shows only an icon anywhere, at any
  size, has an `aria-label`, even when its words are only hidden by CSS.
- **Text is 4.5:1 on what's really behind it.** No opacity on words (`text-ink-soft/70`,
  `opacity-45`): use a colour token. On a tinted ground muted text is `--cp-ink-soft-on-tint`.
- **Focus goes somewhere.** When a press removes its own button (opening or closing
  Organize), focus moves to the one that takes its place, never to the top of the page.

- **Anything a mouse can drag or open, the keyboard can too.** Dragging has a key and a menu
  row that do the same (`useRailStepMove`: Option and an arrow, Move earlier, Move later). Words
  that open when pressed open with Enter, and Tab goes on to the next (`usePageTextKeys`).
- **A change with no words on screen is said** with `announce` (`lib/announce.ts`): a recipe that
  moved, and where to.
- **Never a control inside a control.** A page in the deck is a group holding its fields, not a
  button around them.
- **Arrow keys read a list; they don't leave it.** Moving through Organize stays in Organize.

What a program can't check, press through by keyboard once: the order makes sense, nothing
traps you, and Escape goes back to where you were.

## Selecting several

Everywhere a cook can tick more than one recipe, the same things are true, from the same
helpers (`lib/importSelection.ts`):

- **My recipes and Organize, on a computer and a phone, use `SelectButton` and `SelectionBar`**
  (`components/SelectionBar.tsx`). Select, a secondary button, brings up the floating bar at once,
  at "0 selected", with Select all, the actions and an X that ends it. Ticks show only while it is
  up, and a press on an item then ticks it. A new list of this kind uses them too.
- **A picker for importing has its ticks from the start**: choosing is all it is for
  (`RecipeSourceList`), so there is no Select to press first.
- **It says how many**: "3 selected", from `selectionCount`. When a search or filter is hiding
  some of them, it says that too.
- **The button says how many it acts on**: "Add 3 recipes", from `withRecipeCount`.
- **Delete is offered beside Move**, asks first, and can be undone
  (`deleteOfRecipes`, lib/book/deletion.ts). The Delete key means the ticked recipes.

## Facing pages

One press on words opens them, on whichever page of the open book they are, with the caret where
it landed. A press anywhere else on a page only selects it (`pressFacingPage`).

## Long books

Most of what goes wrong in a big book can't be seen in a small one. Try a change with 40
recipes and a dozen chapters.

- **The page list shows the page on screen** (`useRailFollowsPage`): it moves only when that
  page changes and is out of sight, and never under the cook's pointer.
- **A menu uses the window before it scrolls**: no fixed cap that hides the last chapters.
- **Recipes keep the order they were asked for**, in the chapter they were asked for,
  whichever finishes first (`noteAims`, lib/book/landing.ts). Never place one by the latest
  add target.
- **One search box.** Every list with a search uses `SearchField`, at its one size (Amelia,
  2027-01-01): My recipes, Organize and the import lists. Don't draw another.
- **A phone finds recipes the way a computer does.** Organize has the same search, sort and
  filters on both, from the same parts (`SearchField`, `OrganizeSortMenu`, `OrganizeFilterMenu`,
  `lib/organizeFilter.ts`). Add one to both.
- **Nothing changed is not an edit.** Opening a line and leaving it lights no Undo and saves
  nothing (`updateRecipe`, lib/queue.ts).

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
