# Designs

A design project holds a product's screens as plain HTML and CSS (decision 005), reviewed live
in the reader's browser ([web](web.md#designs)). Phase D2 step 3: agents edit a design through the API
by small operations. Code:
`backend/src/domain/design.ts`, `application/design.ts`, `application/install-sample-design.ts`,
`ports/design-store.ts`, `adapters/{sqlite,postgres}/design-store.ts`,
`adapters/http/design-routes.ts`; [directions](#directions) in `domain/direction.ts`; editing in `domain/design-{html,edit,read}.ts`,
`application/design-{edit,locks}.ts`, `adapters/http/design-edit-routes.ts`; shapes in `contracts/schemas/design-*.schema.json`.

Home requests the first screen as a scaled PNG from the [preview endpoint](api.md).
The backend resolves the version and checks project access before the worker looks up the
image. Only a worker request for missing inputs opens the version's file blobs.

## Workspace files

A page or component with `<bd-use`, `<bd-slot` or `<bd-part` is of the format before 0.97.0. Nothing reads it:
the files are refused with one line that says so and links to the guide, and the app says the same where it would
draw a version stored that way.

| Path | Holds |
| --- | --- |
| `design.json` | Name, optionally the entry screen ([which may be left out](#a-design-without-screens)) and `screens` (the order of the screens), skins, viewports, content profiles, and `rtl: true` when the design supports right-to-left languages, and a default [`move`](#prototype) (`design-file`) |
| `tokens.json` | Values per skin and for every skin; `color.bg` is `--color-bg`; a value may [point at another](#tokens-that-point) (`design-tokens`) |
| `screens/<id>/states.json` | The profiles the screen claims, an optional [`group`](#groups-of-screens) and its states; a state may open one element by `data-id` or [address](#addresses); at most 1,000 states a screen (`design-screen-states`) |
| `interactions.json`, `screens/<id>/interactions.json` | Optional: where [presses](#prototype) lead, on every screen and on one (`design-interactions`, `design-screen-interactions`) |
| `content.schema.json` | The content keys (a JSON object) |
| `fixtures/<profile>.json` | Content for one profile |
| `styles/<name>.css` | Shared classes; token variables only |
| `styles/motion.css` | The design's [motions](#motions): `@keyframes`, by name |
| `flows.json` | Optional: the [flows](#prototype) and the actors (`design-flows`) |
| `components/<name>.html` | One `<template>`, placed with `<ui-name>`, and optionally its own `<style>` ([components](#components)) |
| `screens/<id>/…`, `components/<group>/…`, `layouts/`, `locales/`, `assets/` | The screens, each [a folder](#screens-as-folders), and what they use |

Names are lower case, digits and hyphens, up to 40 characters.

An element that shows a status is marked `data-tone="<name>"` and uses that tone's tokens
(`color.<name>`, `color.<name>-*`); the viewer's [checks](web.md#checks) compare the two.

### A design without screens

A design may hold no screen: it is drawn from the foundation up, tokens first, then components, each with its
[sample](#samples). Nothing is made up to stand for a screen.

- `screens/` may be empty, and the last screen may be deleted. `entry` in `design.json` is optional: when given it names a
  screen there is; a design with screens and no `entry` opens on its first.
- Review opens on the first component page, else the Stylesheet's first page, else says "No screens yet". Matrix says the
  same and leads to Review. A comment on a component or on the Stylesheet then names no screen and state.
- [Checks](web.md#checks) reads the pages of the sampled components.
- A [handoff](#handoff) has the tokens, every component, pattern and layout, the styles and the assets, with no
  `preview.html`; there is nothing to approve first.
- The Home card is the picture of the first sampled component's page, else says "No screens yet".

### Screens as folders

[How a design is laid out](design-structure.md) shows the whole folder. A state is a
record: only what it shows is put on the page. Code: `contracts/src/folder-files.ts` and `folders.ts`
(reading, shared by server and page), `backend/src/domain/folder-checks.ts` (saving),
`web/src/features/design/folders.ts` (the viewer).

| Path | Holds |
| --- | --- |
| `screens/<id>/index.html` | What every state of the screen has, with `<slot name="panel"></slot>` where a part goes |
| `screens/<id>/views/<name>.html`, `dialogs/<name>.html` | A part. It may hold `<slot>` places itself, at most 3 deep |
| `screens/<id>/states.json` | `profiles`, optionally `group`, `show` and `data` for every state, and the states (`design-screen-states`) |
| `screens/<id>/data/default.json`, `data/<name>.json` | Sample data; a named file holds only what differs |
| `locales/<lang>/common.json`, `locales/<lang>/<id>.json` | Words, of several screens and of one. English is drawn, else the first language |
| `components/<name>.html` | A component: a common control. It may also sit one folder down, `components/<group>/`; names are unique |
| `patterns/<name>.html` | A pattern: a piece of the product's own, made from components, used by several screens |
| `screens/<id>/components/<name>.html` | A component only this screen places; see [Components](#components) |
| `layouts/<name>.html` | A page frame, placed with `<ui-workbench>`. It is written as a component and not listed as one |
| `assets/<name>.svg`, `.webp`, `.png` | A picture, shown with `<img src="assets/…">`. The last two are base64 in the API's `text`; the command and the handoff's .zip write the picture itself |

```json
{ "id": "findings-none", "show": { "panel": "views/findings" }, "data": ["no-findings"], "open": "m1/menu" }
```

- **`show`** names the part for each place, over the screen's own `show`; `null`, or no part, leaves
  the place empty. A `<slot>` itself leaves no element.
- **`data`** is read in order over `default`: objects merge, lists and values replace, `null` takes a
  key away. A state's content is, the later winning: the common words, the screen's words,
  `fixtures/<profile>.json` when there is one, `default`, the state's data; then the schema's defaults.
- **`open`** opens an element of what the state shows. Opening a menu or a dialog in Play is going to
  such a state, by an [interaction](#prototype).
- **`data-vars="card.size"`** takes an object of names to numbers from the content and sets each as a
  custom property on the element, `{ "width": 320 }` as `--width: 320`, for the styles to use
  (`calc(var(--width) * 1px)`). Numbers only.
- **Identity.** A `data-id` is unique in the screen's folder. Comments, states and Compare keep
  `screens/<id>.html` and the address, so nothing depends on which file writes an element; edits and
  `read_element` take that name too and find the file. A state is Changed only when what it draws did.
- **Read as one file.** `flatOf` gives everything that asks about a screen one view of it: each part
  once in one page, layouts as components, content in layers. `pageOf` is one state's own page, which
  the frame, the worker and `preview.html` draw. States that show the same parts share a page, so going
  between them changes text in place.

Saving refuses, with file and line: a part, layout, picture, data file or `open` that is not there; a file nothing
uses; an id written twice in a screen; two components, patterns or layouts of one name; a component that places a pattern; a screen's own component
placed from outside that screen; and in screens' markup (their own components apart) and layouts, text or a read attribute written out, a `style` attribute, a `data:` picture and
`data-when` or `data-mark-*` by state (shared components that still use those work). `data-when="empty:…"` stays.

### Groups of screens

A screen's `states.json` may say `group`, up to 40 characters: one level, named as written.
The viewer lists the screens of a group together under its name, at the place of the group's first
screen; screens without one stay where they are. In the panel's
list a screen leaves out the group's name it starts with (Settings appearance is Appearance under Settings), and
a group of one screen with the group's name has no heading. It only says where a screen is listed: setting,
changing or removing it marks no state Changed and lapses no approval
(`drawnEntry`, `domain/handoff-parts.ts`). Agents set it with
`{ "setJson": { "file": "screens/<id>/states.json", "pointer": "/group", "value": "Account" } }`,
and the outline gives each screen's.

## Components

#### Tokens that point

A value of `tokens.json` may be another token's name in braces, `"radius.control": "{radius.pill}"`, as
the Design Tokens format writes it. So a design can keep values (how much), roles that point at them
(what for) and a component's own tokens that point at a role (which part of it), and change a look by
changing what the roles point at. A token that points is written as `var(--radius-pill)` in the frame,
in a handoff and in the `tokens.css` an app syncs, and is said again in each skin's block, so it follows
the skin in use. Saving refuses a name that some skin has no value for, and a circle. Inspect and Styles
in use name the token the style writes, with the value it ends in.

One home for each thing: values in `tokens.json`, a part's markup and style in its
`components/<name>.html`, its words in the fixtures. Code: `web/frame/{expand,render,scoped}.ts`,
`backend/src/domain/design-parts.ts` (checks), `handoff-parts.ts` (the same reading on the server),
and in the viewer `web/src/features/design/drawn.ts`.

`components/` and `patterns/` are for what is reused: a component is a common control such as a button or a
menu, a pattern a piece made of them. A pattern may place components and patterns; a component places
no pattern. Something only one screen places may be written in that screen's
own markup, or kept as `screens/<id>/components/<name>.html`: it is placed, styled and checked as any
component, only by that screen's files, is not listed on the component pages (as `data-piece`), and
counts as its screen for locks. Its name is unique across the design.

A part that only ever sits inside its own group is named after the group, so the two files stand
together: `segmented-control` and `segmented-control-item`. Saving does not check this.

```html
<ui-menu data="menus.screens" side="right">
  <span slot="title" data-text="title"></span>
</ui-menu>
```

- `<ui-name>` is replaced by the element in the `<template>` of component (or layout) `name`, up to
  8 deep and 2000 uses. Attributes other than `data` and `slot` arrive on it as `data-prop-…`.
- **`data="a.b"`**: inside the component `data-text`, `data-v`, `data-each`, `data-when` and
  `data-bind-*` read `a.b.<key>`, from the fixture and else the schema's default, and never the key
  outside it. A component it places reads there too, and its own `data` is a path inside. In a
  list's row, `data` reads from the row's item, else from the fixture, as a row's key does. Without
  `data` everything reads as before. `data` is therefore no `data-prop-` variant.
- **A list in a row.** An element with `data-each` inside a list's row repeats too. Its key reads
  the row's own value, else the fixture's, as any key there does; keys in its rows read the inner
  item, else the fixture, never the outer row's. Element ids are `id.i.j`. One level only: a third is
  refused on saving and stops the screen. The inner lists of one screen draw at most 1000 rows
  together; a list outside a row keeps its own limit of 1000. `data-when="empty:…"` reads no row,
  here as elsewhere.
- **The list element** is bound with what is around it: its own `data-when`, `data-attr-*`,
  `data-mark-*`, `data-bind-*` and `data-v` (a `select`'s value) work. `data-text` on it would replace
  the rows and is refused.
- **`<slot name>` and `slot="name"`**: in a template, `<slot name="x">` is a place; `slot="x"` on an
  element directly inside a use puts it into the place of that name, several in their order, with a
  space between two that have one in the file. What is given reads and is styled where it is written:
  the component's `data` and `<style>` do not reach it (in a list of the component with no `data`
  between, it reads the row, as all of a row does). A slot given nothing shows its own content, which
  is the component's. `<slot name="x" slot="y">` inside a use passes the place on: what is given to
  `x` further out goes into the inner component's `y`.
- **`<style>`** beside the template applies to the elements of that component's own file: not those
  of components it places, nor what fills its slots. A selector's last part must match one of them;
  the parts before it may match anything, such as `[data-skin="dark"] .row`. `:root`, `html` and
  `body` as the last part match nothing. Rules weigh what they would in `styles/` and come after
  them. A `<style>` inside the template, or in a screen, is ordinary markup and reaches the whole
  page, as before.
- **`<template data-piece>`**: markup a design only repeats, such as a picture, a sample drawing or
  a page frame (`data-piece="artwork"` says it too, and `data-piece="brand"` for the logo, which has the
  Stylesheet's [Brand page](#brand)). It is used and drawn as any component, but is
  not listed or counted as one, and Inspect names the nearest component around it that is not a
  piece. A comment on one still opens it.
- **`<template data-sheet="Controls">`**: a label of 1 to 40 characters. Components with the same
  one are shown together, as one [sheet](web.md#component-sheets), instead of each on its own page.
  It changes nothing of how a component is used or drawn on a screen, and a comment stays on its own
  component.

Attributes of `<template>` itself never reach the page.

**How it is scoped.** The frame stamps each element of a component with `data-bd-file` (which
comments already use). The browser parses a component's CSS into a style sheet that is not attached
to the page; every selector, nested ones too, gets `:where([data-bd-file="components/<name>.html"])`
on its last part; a rule whose selector cannot take it, and any rule that is not a style rule or
`@media`, `@supports`, `@container` or `@starting-style`, is deleted; then the sheet is adopted. CSS
is never joined as text, so nothing written in it can close the scope, and the frame's content
security policy holds for it as for every style. Both runtime stamps (`data-bd-file`,
`data-bd-data`) are removed from a design's own markup first.

### Samples

A component or pattern, a screen's own component too, may say in its own file how its page shows it, in two optional
blocks beside its template and style:

```html
<template data-sample>
  <ui-button><span slot="label" data-text="save"></span></ui-button>
  <ui-button size="icon" aria="Close"><ui-icon kind="close" slot="icon"></ui-icon></ui-button>
</template>
<script type="application/json" data-sample>{ "save": "Save" }</script>
```

- The JSON object is all the content the sample's uses read, through `data-text`, `data` and lists. Nothing of the
  screens' content is under it. Words may be written in the markup: a sample is on no screen.
- The first use is the plain one. The page then draws each option once, not their combinations: the values the styles
  select a `data-prop-…` by (or its presence), what the template shows by presence, the states set with
  `data-attr-(disabled|checked|selected|open|aria-…)="prop:x"`, and each `data-kind`. `press`, `label`, `title`,
  `placeholder`, `name`, `value`, `type`, `hidden` and `aria-label` are no options. A further use of the component in
  the sample stands for the options it names, in place of the drawn one, for an option that needs other content.
- At the top of the markup only uses of this component; their slots may hold other components, under the same rule about
  patterns as the component. Saving refuses a second block of either kind, data that is not a JSON object, an unknown
  component, slot, asset or token, and more than 32 KiB, with the file and line.
- Only the component's page reads a sample, and [Checks](web.md#checks) and comparison read that page. Every other
  reader gets the file without it (`contracts/src/sample.ts`): screens, Matrix, counts, "uses", the 2,000 limit, the
  handoff's preview and `sync`. A change to a sample alone ends no approval and marks nothing Changed. The script is
  parsed as data and never run. The files of a handoff and of a design folder keep it, as written.

### Per use

- `data-attr-<name>="key"` fills an attribute from the content, read as `data-text` reads (under `data`,
  in a list's rows, else the schema's default; an unknown key stops the screen).
  `data-attr-<name>="prop:label"` takes the use's `label`; when the use gives none, what the template
  writes stays. On a use in a template `prop:` hands a property on, and a key gives one from the
  content (below).
- The list is closed (`contracts/src/attributes.ts`): `aria-*`, `role`, `title`, `alt`, `placeholder`,
  `value`, `type`, `name`, `maxlength`, `readonly`, `disabled`, `checked`, `selected`, `open`,
  `tabindex`, `for`, `href`, `data-press` and any other `data-<name>` that
  `data-mark-<name>` could set, but `data-kind`, `data-style`, `data-piece` and `data-sheet`. `class`,
  `style`, `src` and event handlers are not on it: the styles a thumbnail is sent, and whether a
  screen differs, are judged by the classes written.
- **Values with a grammar** are checked by the frame and on saving (`fillValueProblem`):
  `data-press` is a press's name (`^[a-z0-9][a-z0-9-]{0,39}$`); `maxlength` digits; `href` runs no
  script. A bad one stops the screen with a message. Given `null` or `""`, the first two are left off.
  Saving also reads every value the content gives, in every row of every content set a screen is
  designed for (`domain/links.ts`, `row-values.ts`).
- **On a use**, `data-attr-<property>="key"` gives that property from the content, read where
  the use is written (so in a list's row it is the row's). Every `prop:<property>` in the component
  reads the key, also what it hands on to a component it places, and the component's element has
  `data-prop-<property>`. The frame marks such a binding `data-bd-from`, a stamp of its own like
  `data-bd-data`. Not `name`, `data`, `kind` (decided as the component is placed), `slot`,
  `data-id`, `data-bd-*`, `data-prop-*`, `data-attr-*` or `data-press`; a use says `press`.
- `disabled`, `checked`, `selected`, `open` and `readonly` are set or removed: `false`, `0`, `null` and, from the
  content, empty text remove them.
- What people read (`title`, `alt`, `placeholder`, `value` and the `aria-` texts) is content: Break
  UI fills it, a screen's outline lists its key, builder notes cover it, and Checks judge it for
  unformatted values.
- Ids a component's elements both have and name (`aria-labelledby`, `aria-describedby`,
  `aria-controls`, `for`, `href="#…"` and the like) are the first use's as written; a further use,
  and a further row, gets `<id>-bd2`, `-bd3`, and its references follow (`web/frame/fill.ts`). So a
  style by `#id` reaches the first only.
- `data-mark-<name>="state:a b"` sets `data-<name>="true"` in those states, with the rules of
  `data-when` above. The name may not be one the runtime uses (`open`, `tone`, `prop-…`, `bind-…`).

### Kinds

Inside a component's `<template>`, an element with `data-kind="back"` (a space-separated list is
allowed) is put on the page only when the use's `kind` is one of them. The others are left out as
the component is expanded, not hidden, so a component of many shapes costs each use only its own. A
use without a `kind`, or with one no element names, gets the elements without `data-kind`. The
template's own element is always drawn, and `data-kind` itself does not reach the page. It reads the
`kind` attribute as written on the use, and applies to what the component writes, slot content
it gives to components inside it too; what a screen writes is not touched. A kind that is left out
has no address on that use. A change to it is no change to a screen that does not draw it: the
server compares each component as the screen's uses draw it (`handoff-parts.ts`), so no approval of
such a screen lapses. A design saved before this that styled `[data-kind]` inside a component now
loses those elements.

### Addresses

An element drawn from a component has, on each screen, an address: the `data-id` of its use and its
own, `m1/title`; a use inside a component adds a step, `panel/menu/row`
(`contracts/src/address.ts`, at most 9 steps). The anchor is then `screens/<id>.html` and the
address. It is what a comment, a finding, a Break UI answer, Inspect, part names and a state's
`open` use. Saving gives a use without a `data-id` one, as it does elements.

- What a screen writes, slot content included, keeps its file and its own id.
- A component's outermost element also answers to its use's address, `m1`. So when an element `m1`
  of a screen becomes a use with `data-id="m1"`, what was said about it stays on the component's root.
- A list's rows share one address and are told apart by copy, as rows of a screen's own list are
  ([comments on a row](#list-rows)).
- An anchor stored as `components/<name>.html` and an id resolves to the first use on the screen it
  was made on. Under a use with no `data-id` (a version saved before this) that stays the anchor.
- In `open`, an address is taken first, then the screen's own id, then a use's address, then the
  first element with that `data-id`.
- The reading is `web/frame/address.ts` in the browser and `handoff-parts.ts` on the server.

### List rows

A comment on a list's row, or on an element in one, keeps `element.row` beside the address: `number`,
the row's place from 1, and `text`, the first 80 characters of what the row's own `data-text` keys show
(left out for a row that shows none). It is optional: a comment from before has none, and one sent
without it is on every row. On a later version the row is the one with that text (the nearest to the
number when several have it), else the one that still has more than half of its words; the comment
shows where the row is now and its pin follows. Where there is neither, as when the row was removed,
it says the row has moved and has no pin. On another content set, and for a row without text, it is
the row at the number. A fix whose `place` names another element drops the row. The viewer works this out from the
version's markup and fixtures (`features/design/listRows.ts`); the server keeps and gives back what
was sent, in the review, the handoff's `handoff.json` and its README. "Task row 3" is named from the
list's key. Rows of a list inside a row are not told apart: a comment, and a Break UI answer, on one
is kept on the inner list's element in its outer row.

### Shown by state

`data-when="state:loading failed"` shows an element only in those states of its screen, in screens,
slot content and components; a component reads the state of the screen that places it. It takes
state names only, not `empty:` as well, and not on a use, `slot` or `template`. A name no
state has is refused with file and line: a screen's file is judged by that screen's states, a
component by the states of the screens that place it.

### Styling a part does not hold

The outline's `unheld` counts, for each file of `styles/`, the rules whose last part matches an
element of a component, and of a list's rows
(`backend/src/domain/unheld-styles.ts`). A rule counts when it could match: it reads markup as
written, by one element's tag, classes, id and attributes. A bare tag (`button {}`), `body` and `*`
are base styles and are not counted. The viewer does not show it.

### Seen on their own

Review lists a design's components and shows one alone ([web](web.md#components-in-review)), and
[Checks](web.md#checks) warns of one nothing uses and of markup copied by hand. A person or an agent may
[comment on a component](#comments-on-a-component).

Structure is a component's, data is not. A row, cell, card, list or table is a component with named
places (`<slot name="icon">`, `title`, `description`, `action`), so their order and look are set
once; rows come from the fixture with `data-each`; a screen holds layout, uses and data. A slot
called `content` that takes anything leaves each screen to write the structure itself.

### Icons and artwork

Two kinds of component are pages of the [Stylesheet](web.md#stylesheet) and are not listed, counted
or walked in Components.

- **Icons** are one component named `icon`, whose kinds are the icons, chosen by the attribute
  `kind`: `<ui-icon kind="back">`. Each icon's shapes are best marked
  `data-kind="back"` ([Kinds](#kinds)), so that a use carries its own alone. The kinds are read from
  `components/icon.html` alone: every name a `data-kind` of its template gives, then every attribute
  selector of the exact form `[data-prop-kind="name"]`, the quotes double, single or left out, with `=` and no other operator,
  where `name` is letters, digits, `-` and `_`. It is written in the component's `<style>`, beside or
  inside the template; comments are not read, and neither are `styles/`. Each name is listed once, in
  the order first written, used by a screen or not. With neither, or without the file, there is no
  Icons page and `icon` is an ordinary component.
- **Artwork** is a component whose `<template>`, or the template's element, has
  `data-piece="artwork"`: a picture or a sample drawing. Where it has kinds, read from its own file
  as the icons' are, each kind is a drawing of its own, listed by file, then in the order written.
- <a id="brand"></a>**Brand** is a component marked the same way with `data-piece="brand"`: the logo. Its drawings are
  told as artwork's are, and the [page](web.md#brand-page) places them by kind: `symbol`, `horizontal`, `stacked`,
  `wordmark`, `app-icon`, a kind ending `one-colour`, or any other name. The tokens named `color.brand-*` are its
  brand colours, shown there and on Colours; a change of one changes both pages. The template may say
  `data-clear-space` and `data-min-size`, lengths in px (`24` or `24px`, of the drawing at its own size): the clear
  space on every side, and the smallest height. Neither is made up where the design says nothing. A design with no
  `brand` component has no Brand page, whatever its tokens. A release before this one reads `brand` as any other
  `data-piece`: the logo is not listed and has no page.

  ```html
  <template data-piece="brand" data-clear-space="24" data-min-size="20">
    <span class="logo">
      <svg data-kind="symbol horizontal app-icon" …>…</svg>
      <b data-kind="horizontal wordmark">Acme</b>
    </span>
  </template>
  ```

### Comments on the Stylesheet

A comment with `style` (`{ page, name? }`) is on a page of the Stylesheet, `colours`, `type`,
`spacing`, `radius`, `shadow` or `motion`, and with `name` on that token of `tokens.json` (such as
`color.accent`) or motion of `styles/motion.css`. `element.file` is one of those two files and
`element.id` is `style`; `screen` and `state` are required as for a component and say only where it
was made from. It takes no `move` and no `component`, counts on no screen, and a fix's `place` does
not move it. It is refused when the version has no such name on that page, or, without a name,
nothing on the page. `gone` names it when the head version lacks it (`missing: "element"`), and the
viewer lists it with the gone comments. `?screen=` leaves it out. A handoff lists every unresolved
one, with the token or motion to change. Nothing is migrated; a release before this one refuses to
show a review that holds such a comment.

Icons, Brand and Artwork take [comments on a component](#comments-on-a-component) instead: `icon` with the
variant `kind=<name>`, or the artwork's own, with that variant where the drawing is of a kind, pinned
in that component's file.

## Motions

A motion is written once, as `@keyframes <name>` in `styles/motion.css`, and used by that name with
`animation` or `animation-name`, in `styles/` or in a component's `<style>`. Transitions have no
name; they are written where they apply. Speeds and easings are tokens of `tokens.json` (such as
`motion.fast` and `motion.ease`); a time or an easing no token gives is a Token drift notice on the
element that moves, not a refusal. Code: `backend/src/domain/motions.ts`.

- A component's own `<style>` may not hold `@keyframes`; the problem names its line and this file.
- A name nothing defines is a problem with file and line. Keyframes written elsewhere (another file
  of `styles/`, a `<style>` in a screen or a template) are names too, and reach the page as before.
  A design without `styles/motion.css` is judged only in its components' own styles. `style="…"`
  attributes and names in quotes are not judged.
- With reduced motion, thumbnails, comparisons and checks, the frame shows where a motion ends
  ([web.md](web.md)). A motion should therefore end where the part rests: give `from`, not `to`.
- `handoff.json` lists each motion of `styles/motion.css` with the rules that use it and their
  speeds, and the handoff's README lists them too; the outline names them. Inspect names a part's motion.

## Prototype

In [Play](web.md#comment-inspect-and-play) a control says only what was pressed, and the
interactions say where that leads. Code: `contracts/src/interactions.ts` (one resolver, for the
server and the page), `backend/src/domain/links.ts` (checks), `web/frame/{press,transition}.ts`,
`web/src/features/design/{usePlay,usePlayGuide,moves}.ts`, `web/src/features/prototype`, `web/preview`. Play lists
and [approves interactions](#approving-interactions).

- A press is a name, such as `open-project`: `press="add-project"` on a use, `data-press` on a plain
  element, and `data-press="prop:press"` in a component for the name its use gives (removed when the
  use gives none; not passed on through a nested use). `data-attr-press` on a use and
  `data-attr-data-press` on an element take the name from the content, so rows of one list may press
  different things ([per use](#per-use)). It may be written on what is put into a slot.
- A `<select>` needs no press to open: write its `<option>`s, from the content with `data-each`. Picking a value is
  the press, not opening the list: the picked option's `data-press`, else the select's.
- `interactions.json` at the top holds what is the same on every screen, `screens/<id>/interactions.json`
  what is one screen's, in all its states or some:

  ```json
  {
    "on": { "open-project": { "target": "review.default", "move": "screen-in" } },
    "states": { "uploads": { "on": {
      "upload-finished": { "by": "itself", "target": "uploads-done", "or": { "fails": "uploads-failed" } }
    } } }
  }
  ```

  The state's rule wins, then the screen's, then the design's; `null` switches off one that would be
  inherited. A `target` is a state of this screen or `screen.state` (at the top only the latter), or
  `back`: the place before, in this play, else the screen's default state. No state may be called
  `back`. `by` is `itself` or `typing`, for what nobody presses; `or` names other outcomes.
- Instead of a `target`, a rule of a screen may change what is on view: `add` lays states of this screen over it,
  `remove` takes them off again, or both. A state laid over another gives what it says itself, its own `show`,
  `data` and `open`, and not what the screen says for all its states. So one menu opens from every state, and is
  drawn and reviewed once:

  ```json
  { "on": {
    "open-models": { "add": ["model-menu"] },
    "pick-sonnet": { "add": ["sonnet"], "remove": ["model-menu"] },
    "close-menu": { "remove": ["model-menu"] }
  } }
  ```

  Several may lie over one state, the last on top; one added again comes on top. Where the state that is taken off
  is the one stood in, the screen's default state is under the rest. One state over a default state that says
  nothing of its own is that state, with its address. Rules of the states laid over win, the last first, then
  those of the state under them. `back` undoes the last press. A `target` leaves all of it. The page stays
  scrolled where it was and moves by the rule's own `move` alone, never the design's. An actor's `instead` is not
  read. It holds in Play, a flow's address and `preview.html`; the address does not say it, the history entry does
  (`features/design/laid.ts`). `data-when="state:…"` holds in every state that is on view. Such a change is an
  [interaction](#approving-interactions) inside its screen, `screen.press.screen`. A design with one hands its
  screens' files to `preview.html`, which puts the page together. The top `interactions.json` takes no change.
- `move` is the motion between the two places, `design.json`'s `move` without one. The new screen runs
  the motion over the old, which runs `<motion>-out` if there is one, both for `motion.move` (else 240
  ms) with `motion.ease`. None with reduced motion or where the browser has no view transitions.
- `flows.json`: `flows`, at most 50, each `{ "id", "name", "start" }` and perhaps `goal` (1 to 120
  characters), `actor`, and `steps` with `ends`. A step is a press's name, or `{ "do", "result" }` for
  an outcome of the rule's `or`; the places between follow from the interactions, and `ends` is where
  the last one should arrive. Play guides through them ([web](web.md#comment-inspect-and-play)) and
  makes a step whose rule says `by` itself, after a moment. A flow is played as its actor. Its
  address is `<installation>/projects/{p}/design/flows/{id}`; the outline gives it as `link`, with
  `?version=draft` to show what was last saved. Without `version` it plays the newest named version,
  the head while none is named. It needs what the project needs: there are no public links.
- `actors`, at most 10: `{ "id", "name", "start", "sees"?, "instead"? }`. `instead` maps the place an
  interaction or a flow's start leads to, to the one this actor is taken to; `sees` lists what is
  drawn for them as it is, whole screens or `screen.state`. A place that is neither, nor their start,
  is said in Play to be not drawn for them. Play shows **View as** from two actors on.
- The handoff lists the flows that start and end on an included screen, and the actors that start on
  one; `preview.html` follows the interactions and applies no actor.
- Refused on saving, with file and line: a state to add or remove that the screen lacks, an unknown screen, state or motion in an interaction, a
  flow's `start` or `ends`, or an actor's `start`, `sees` or `instead`; an unknown actor of a flow; a
  repeated flow or actor id; a press that is not a name. What a half-finished design may still have
  is a finding, not a refusal ([ways](#ways)).

A design comment may keep a move it was made about: `move` with `from` and `to`, each a screen and
state, and the `motion`, none when the press moved by none. Saving refuses one whose screens or states
the comment's version lacks, whose motion `styles/motion.css` lacks, or whose `to` is another screen
than the comment's. Comments without it are unchanged.

What is typed on one screen is not carried to the next. Neither the interactions nor `flows.json` is a
screen's difference between versions.

## Ways

Whether the product can be walked, read once from a version's files
(`backend/src/domain/{design-ways,drawn-presses}.ts`, `application/design-ways.ts`) and served by
`GET …/design/versions/{v}/ways` (`design-ways-response`). Each finding has its file and line. None
refuses a save or holds back an approval.

| Kind | Finds |
| --- | --- |
| `unanswered` | A press that a state draws and no rule answers; `null` counts as an answer. One finding for a place in a file on a screen, with the states |
| `unused` | A rule without `by` that holds in no state drawing its press |
| `flow` | A flow with a step no rule answers or no control of the state makes (none is needed where the rule says `by`), with an outcome the rule lacks, or that arrives elsewhere than `ends`. It is walked as its actor |

The answer's `unreached` is information, not a finding, and Checks and the panels say nothing of it: the
states that no used rule leads to from another state (`target` or `or`) and that are not the entry screen's
first, a flow's or an actor's `start`, or an actor's `instead`; `back` never counts. Most are conditions,
such as loading, an error or an empty list, that no press is meant to bring on. `beetle-design design ways`
prints it.

A state's controls are read as the frame draws it, without drawing it: its page with the components
placed, for each content set it is designed for, without what `data-when` or `hidden` keeps out, rows
only of lists that have some, without disabled controls and without a plain element whose only words
are empty. What a style hides, and what a dialog covers, counts as drawn.

The answer also gives each flow's path. [Changes](web.md#designs) lists the flows whose path differs.

## Checks

A version's files are checked as a whole before any is stored (`designProblems`); a refusal
names each file, and the line when one is to blame (up to 50):

A save's [operations](#editing-api-agents) are applied and the files are checked a step at a time
(`application/in-turns.ts`), and so are the screens a direction's checkpoint changes, so the
server answers other requests meanwhile. While operations are applied, each text of a markup file
is parsed once (the texts read last, 1 MiB of them). What a file's content alone breaks is kept by
its hash (2 MB), so an unchanged file is not judged again. A save whose base stopped being the head
meanwhile is refused as any stale save is.

- No scripts: no `<script>`, frame, `link`, `meta` or `base`, no script URL and no event handler
  attribute (`backend/src/domain/event-handlers.ts`; a property such as `only-mine` is none).
- Only the paths above; at most 10,000 files, 1 MiB each, 16 MiB together, UTF-8.
- `design.json`, `tokens.json`, every screen's `states.json` and `content.schema.json` present and valid;
  fixtures and the content schema are JSON objects.
- Every `x-kind` in `content.schema.json` names a [content kind](#content-kinds-and-sets); the
  problem names its place in the schema and the kinds there are.
- References agree: the entry screen, when one is named, has a file, every profile a fixture, every skin token
  values, every screen a `states.json`, claimed profiles exist, state ids are unique per screen.
- Styles, a component's `<style>` too, name no raw colour (`#hex`, `rgb()`, `hsl()`, `oklch()`, …)
  and define no custom property: values live in `tokens.json`.
- Once everything above passes: a component's `<style>` has no attribute and only the grouping rules
  [above](#components); a slot has a name, once in its component, and is not the template's own
  element; a use gives only slots its component has, and nothing without `slot` when that
  component has slots; a component's `<template>` holds one
  element and no text beside it (a stored version that holds more still opens, and draws the first); `data` is a dotted path, and the content
  schema or a fixture has an object there (for every use a screen reaches).
- Markup has no `script`, `iframe`, `frame`, `object`, `embed`, `link`, `meta`, `base` or
  `form` element, no `on…` handler attribute and no `javascript:`, `vbscript:` or non-image
  `data:` URL, checked on each line and on the parsed elements (entities decoded). The only
  script is the viewer's runtime.
- Markup is well shaped, so edits can splice it by position: every element but a void one
  (`input`, `img`, `br`, …) has its end tag, nothing is misnested or nested more than 200
  deep, and no `data-id` appears twice in a file.

## Content kinds and sets

What fills a screen to break it. The idea and most of the values are Emil Kowalski's
[break-ui skill](https://aiforui.dev/skills/break-ui) (MIT). Code: `contracts/src/content-*.ts`
(kinds, fields and notes, for the browser and the server) and
`web/src/features/design/breaking/` (values, sets and rounds; the screens use the sets and Break UI's run the rounds).

**Kinds**: `person-name`, `email`, `link`, `file-name`, `id`, `job-title`, `label`, `message`,
`count`, `money`, `percentage`, `date`, `status`, `list`. A field's kind is `x-kind` in its
schema, else guessed (`guessKind`): from its type, enum and format; then from the last words of
its name, unless the Demo value speaks against it (`email` needs an `@`); then from the Demo
value's shape. A key made from its own text (`new-comment`: “New comment”) is judged by the text
alone. A text nothing else tells is a label, or a message when long. Switches, symbols and
initials have no kind and are left as they are. A design cannot bind an image, so there is no
image or avatar kind.

**Values** are believable ones per kind, worst first, that the schema allows: `minLength`,
`maxLength`, `minimum`, `maximum`, `maxItems`, and `pattern` when running it cannot take long
(else it is not checked). A text over the limit is cut at a word, or left out when a cut one would
be nonsense (dates, numbers). A field with an `enum` only gets values of the enum. Addresses use
example domains.

**Interface copy** (a field's `copy`): a label outside a list, unless it is a thing's name
(`workspace.name`) or a `title` or `subject` that a list's rows also show. The four sets keep its
Demo text. In rounds its one value is `translated`, a German word or French sentence about 40 %
longer, marked `if: 'translated'`: a break it causes counts only for a product that is translated.

**Optional**: a field that may be `null`, or that its object's `required` leaves out. Where no
`required` is declared, only a list row's job title, message, date, status and link are.

**Sets** (`setOf`), each a whole fixture made from the Demo one, the same every time:

| Set | Holds |
| --- | --- |
| Worst case | At least 8 rows (within `minItems` and `maxItems`) with the failures mixed over them: a long name, a long address, a one-letter name, a missing value, right-to-left and stacked accents further down; other fields at their worst |
| Empty | Lists with no rows, optional text missing |
| One | One row, every count of things at 1 |
| Many | 1,000 rows, or `maxItems` if lower |

A count whose name or words make its list plain (`member-count`, “3 invoices”) says how many rows
the set has. Required fields are never left out. A list inside a list's row keeps its Demo rows:
the page repeats the outer list only.

**Rounds** (`roundsOf`) are the fewest whole fixtures that give every field each of its values,
all fields at once; each says which field, and which row, got which value. `aloneOf` gives the
Demo content with one field alone at one value and size.

**Notes for the builder** (`builderNotes`): initials, one and many, number, money and date
formats, and missing optional values, each with the fields it is about.

## Versions

The history is internal, never exported as a repository (decision 008); one named version is [handed off](#handoff). Each file's bytes are a blob
(the blob store of [services](services.md#blob-storage)); a version is the full list of path →
SHA-256 in `design_version_files`, with its row in `design_versions`: `seq` from 1 within the
design, a `name` (`v1`, `v2`, … in order) for a named version or none for a checkpoint, a
`message`, `created_at` and `created_by` (`installation`, `local`, `user:<id>` or
`agent:<name>`). A version is added only after the head it was based on, in one transaction
that also records the blobs it names. Design files count as named for removal and the
unused-files sweep. A file the base version or checkpoint already names costs no storage call:
the commit requires that base, so the sweep kept it. The others are stored before the commit,
and after it each is written again if the sweep took it in between. Blob storage calls for
several files go eight at a time (`application/in-parallel.ts`). Removing the project removes its versions and every blob nothing else names.
Projects carry `kind`: `design` once the project has a design, else `screenshots`. A design's
project may also hold revisions of screenshots, its [implementation](#design-and-implementation).

## API

- `GET /api/v1/projects/{p}/design`: `{ project, head, versions, total }`, the 200 newest
  versions, newest first; when none of those is named, the newest named one takes the oldest's
  place. 404 `project_not_found` for an unknown project or one that is not a
  design.
- `GET /api/v1/projects/{p}/design/versions/{v}/files`: `v` a version id or `head`; every file
  as text, sorted by path. 404 `version_not_found`. A version never changes; texts are kept in
  memory by hash (16 MiB). With `?since=<version id>` on the main design the server sends
  each missing blob once and lists the other target paths and hashes under `reused`. The base
  belongs to the same project. The answer is
  `private, no-cache` with a tag: a browser keeps it, and a 304 spares the download.
  The union is the target manifest, so removed paths disappear and a rename can reuse its blob.
  A missing base uses an empty manifest. Home previews and directions keep their own reads.

- `POST /api/v1/projects/{p}/design` with `{ message?, files: [{ path, text }] }`
  (`design-create-request`): creates the design as version v1, through the same
  [checks](#checks). 201 `{ project, version }`; 409 `design_exists`; 422 `design_invalid`.
  A project that does not exist is created, by the Owner or an Admin of the installation; a
  screenshot project without a design gains one, by its Admins too. A token needs **edit
  designs**. The body is at most 24 MiB, over MCP 1 MiB: start small and add screens by
  [operations](#editing-api-agents).

The reads admit anyone with a role on the project. The first also answers `editing`, the screen locks held now.

## Design and implementation

One project may hold a design and the screenshots of what was built from it. A bundle joins a
design by naming its project (`?project=`, [uploads](uploads.md)); a design joins screenshots by
the `POST` above. Nothing else is shared: comments, decisions and history stay with their side.
Code: `application/sides.ts`, `ports/sides-store.ts`, `adapters/http/sides-routes.ts`; pairing in
`web/src/features/sides/pairing.ts` ([web](web.md#design-and-implementation)).

- `GET /api/v1/projects/{p}/sides`: `{ design, implementation }`, which sides the project has.

The same id always means the same comparison: pairs are found by id in the viewer, never stored,
and nobody sets or corrects one. A case `screen.state`, `screen:state` or `screen--state` is that
state's; then the same words joined otherwise, and a screen's id alone for its default state,
unless another case has the state. Skins and viewports pair by equal ids, case ignored. A case that
matches no state is **Not in the design**, and the viewer names its id: fix the name and upload
again.

## Editing API (agents)

Under `/api/v1/projects/{p}/design`. One URL takes either credential, as `review.json` does
(decision 016): a [token](security.md#personal-access-tokens) (`Authorization: Bearer`, writes
as `token:<id>`; edits need **edit designs**, comments and decisions **comment and decide**, both
within its person's role) or a browser
session (reads for any role on the project; comments and decisions for Reviewers and above,
edits and `fix` for its Admins; writes with CSRF). Every read takes
`?version=<id>` (default `head`). `?direction=<id>` makes a route work on a
[direction](#directions).

| Route | Answer |
| --- | --- |
| `GET /outline` | The design read small (`backend/src/domain/design-outline.ts`): each screen's id, group, claimed profiles and state ids; components, patterns and layouts by name, file and root element id; the classes each stylesheet defines, tokens, motion names, content keys, the design's own `on`, `flows` (id, name, start, actor, link), `actors` (id, name, start), `unheld` counts and `editing`. A whole design is too large to read at once, so elements are read a screen at a time |
| `GET /outline?screen=<id>` | That screen alone: its `files` and their elements, its own components as `parts`, its `interactions.json`, the flows that start or end on it with their steps, and what each actor sees or is taken to there. An unknown screen is `screen_not_found`. An element is `{ id, tag, parent, class, key, each, use, data, slot, press, text }`, empty fields left out; `press` is a name, `prop:name`, or `{key}` where the content gives it; `parent` is the nearest element around it with an id. `version` is the head to send as `base` |
| `GET /elements?file=&id=` | One element's markup with its children and its line |
| `GET /search?q=` | Lines that contain `q` (case ignored, up to 100), with the element id on the line |
| `GET /versions/{v}/changes?against=` | Files added, removed and changed, and elements by id (`added`, `removed`, `changed`: tag, attributes, own text or children's order), and `flows` whose path differs (`before`, `after`), against the version before unless named |
| `POST /operations` | `{ base, agent?, message?, operations }`: applied in order, all or none, as one checkpoint (201 `{ version, inserted }`) |
| `POST /versions` | `{ base, message }`: names the head checkpoint the next `vN` (201) |
| `PUT /locks/{screen}`, `DELETE /locks/{screen}?agent=` | Takes or renews, or gives up, a screen's lock |

Operations, each an object with one member (`design-operations-request`):

| Operation | Example |
| --- | --- |
| `setToken` | `{ "skin": "dark", "name": "color.accent", "value": "#4f8cff" }`; `skin` `all` for every skin, `value` null removes |
| `setAttribute` | `{ "file": "screens/inbox.html", "id": "h2", "name": "class", "value": "row gap-2" }`; null removes; `data-id` never changes |
| `insert` | `{ "file", "target": "nb", "at": "after", "html": "<button class=\"btn\" data-text=\"inbox.new\" data-press=\"new-task\"></button>" }`; `at` is `before`, `after`, `start` or `end` |
| `move` | `{ "file", "id": "d4", "target": "d2", "at": "before" }` |
| `remove` | `{ "file", "id": "t7" }` |
| `replace` | `{ "file", "old", "new" }`: `old` must occur exactly once |
| `setJson` | `{ "file": "design.json", "pointer": "/name", "value": "Mossy" }`; no `value` removes |
| `setFixture` | `{ "profile": "empty", "key": "inbox.title", "value": "Nothing yet" }`; digits index lists |
| `renamePress` | `{ "from": "new-task", "to": "add-task" }` |
| `writeFile`, `deleteFile` | Creates a file that does not exist yet; deletes one |

- `renamePress` renames a press everywhere it is written: `press` and `data-press` in markup, a property a
  component presses with, the content (and schema values) a control takes its press from, the rules of every
  `interactions.json` and the flows' steps. It holds for the whole design, and is refused where `to` is
  written already or `from` nowhere (`domain/rename-press.ts`).
- `file` and `id` name an element where it is written; `screens/<id>.html` and `components/<name>.html` also find
  it in a [folder](#screens-as-folders), and the answer names the file. `replace` needs the real file. An address (`m1/title`) is refused: the
  refusal names the component file and id, on how many screens it is used, and what to edit to
  change only one use. `read_element` with an address answers that file, id and markup, with
  `address` and `screens`.
- Edits splice the source at the parser's positions, so the rest of a file keeps its
  formatting; a JSON file an operation changes is written back with two-space indentation.
- Every element of a markup file a batch touches gets a `data-id` (three or more hex digits,
  unique in the file) when it has none; `inserted` names the ids given to inserted elements.
  `<style>`, `<slot>` and `<template>` get none: nobody can point at them.
- The result is checked as a whole ([Checks](#checks)) before anything is stored. JSON keys
  `__proto__`, `constructor` and `prototype` are refused, values nest at most 32 deep, and a
  list index is digits (`-` appends). Refusals change nothing and name each problem in `problems`
  (`operation`, `path`, `line`, `message`): 409 `head_moved` (the base is not the head; the
  message names the head), 422 `operation_refused` (an operation cannot apply: unknown element,
  text matched twice, missing file) or `design_invalid`, 423 `screen_locked`.
- **Locks** (decision 006): a batch that changes `screens/<id>.html`, or the screen's folder or words, is refused while another
  holder (the credential and the `agent` name) has that screen's lock; once it is stored, its
  holder takes the lock.
  A lock lasts 45 seconds; `PUT /locks/{screen}` renews it while an agent thinks. Locks are kept
  in the backend's memory (one instance per installation); a restart ends them. Reviewers see
  them read only in Review's dock ([web](web.md#designs)).
- A checkpoint's `by` is `token:<id>` for a token, else the session's account.

## Directions

A direction is a named alternative to the design (D5); people compare, comment on and choose them
[in the web app](web.md#compare-on-variants). Code: `domain/direction.ts`, `application/directions.ts` and
`direction-files.ts` (reading and storing for either), `ports/direction-store.ts`,
`adapters/{sqlite,postgres}/direction-store.ts`, `adapters/direction-rows.ts`,
`adapters/http/design-direction-routes.ts`; shapes `design-direction*`.

A direction is compared on screens, components and Stylesheet pages. Its `differs` lists screens only;
which components and pages it changes is worked out in the web app from its files and the start version's
([web](web.md#variants-of-a-part)). There is no pick of a component or page, which screens share: an Admin
uses the whole direction.

**Stored** in `directions` (name, sentence, `state` `open`, `used` or `closed`, the design version
it started from, how it closed, the screens it changes), `direction_versions` (its checkpoints,
`seq` from 1; starting makes one that changes nothing) and `direction_files`: per checkpoint every
file that then differed from the start version, with a null hash for a deleted one. Its files are
the start version's with those over them, so a later change to the design does not reach it. A file
put back as it was leaves the list. The design's `versions`, head, approvals, handoff, comparison
and project list never read these tables.

**The same routes** as the design's, with `?direction=<id>`: `versions/{v}/files`, `outline`,
`elements`, `search`, `versions/{v}/changes`, `versions/{v}/ways`, `operations`, `locks`, `review` and
`comments`. `v`,
`base` and a comment's `version` are then checkpoints of the direction, with the same `head_moved`
rule, and locks are its own. `changes` compares a first checkpoint with the start version, and
`against` also takes a version of the design. Every other design route refuses `direction` with 400
`direction_not_supported`, never ignores it: there is no naming, decision, sorted break or handoff
on a direction.

| Route under `/api/v1/projects/{p}/design/directions` | Who | Answer |
| --- | --- | --- |
| `GET /` | Any role, or **read** | `{ directions, people }`: open ones oldest first, then the newest 200 others |
| `GET /{d}` | The same | `{ direction, people }` |
| `POST /` `{ name, sentence }` | Project Admin or **edit designs** | 201 from the design's head; 409 `too_many_directions` (4 are open), `direction_name_taken` (among open ones, case ignored) |
| `POST /{d}/close` | The same | The direction, `closed` |
| `POST /{d}/use` `{ head }` | Project Admin's session only | 201 `{ direction, version }` |
| `POST /picks` `{ base, picks, heads?, dryRun? }` | Project Admin's session only | 201 `{ version, also }`; 200 with `version: null` for a dry run |
| `DELETE /{d}` | Project Admin's session only | 204; 409 `direction_open` |

A direction answers `{ id, name, sentence, state, from: { id, seq, name, after }, head, createdAt,
by, differs, comments: { open, fixed, resolved }, editing, closed: { at, by, for } | null, version }`.
`from.after` is the newest named version at or before the start; `differs` lists the screens it
changed against the start ([below](#which-screens-differ)); `closed.for`
names the direction used instead (null when picks used more than one); `version` is the design version a used one became. Unknown:
404 `direction_not_found`. A used or closed direction is read, never written or reopened (409
`direction_closed` for edits, locks and every comment write).

### Which screens differ

`domain/screen-differs.ts` lists a screen when something it uses changed: its HTML, its entry in
`states.json`, a component it places (through other components too); a schema or fixture value under
a content key they bind (inside `data-each`, the list's key, so the whole list with its inner lists
and the presses its rows give); a CSS rule added, removed, changed or
reordered whose selector can match the classes, ids, attributes and tags in that markup
(`css-rules.ts`), with the tokens those rules read. A change to `design.json` lists every screen.
A selector it cannot judge counts as a match, because a missed difference is worse than an extra
one. [Approvals that carry](#approvals-that-carry) use the same rule. The list is worked out when an open
direction is read and kept in memory by its head, so directions stored by 0.30.0 are right too.

A pair of versions is compared once (`application/screen-comparison.ts`), for the list and for the
differs route alike, and kept by the two version ids. What the two share is read once
(`domain/screen-pair.ts`): the style rules, each file's markup and JSON, the tokens. A screen none of
whose files, nor anything every screen is drawn with, changed is the same without being judged.
Other requests are answered between one screen and the next, and requests for the same pair wait for
one computation.

**Using** one merges by whole file against its start version: a file changed on one side is taken
from that side; one changed on both is refused with 409 `merge_conflict` and listed in `problems`,
unless both are byte-identical (or both deleted it). Nothing is merged inside a file. The result
passes the [checks](#checks), and may not place a component that one side removed (422
`design_invalid`). It is stored as the design's next named version, the direction is marked `used`
and the other open ones are closed, in one transaction. `head` is the direction checkpoint the
person saw; 409 `head_moved` when it, or the design's head during the merge, has changed. Screen
locks do not stop it.

**Picks** (`domain/picks.ts`, `application/direction-picks.ts`) make the next version from a
direction for each of several screens: `picks` is `{ screen: direction }`, `base` the design's head
the person saw, and `heads` the head of each direction they saw (409 `head_moved` for either). A
screen left out keeps the design's; each picked direction must be open and change the screen. From
each direction comes, by whole file, what only its picked screens use (their HTML, and a component no
other screen places) and every file screens share that it changed (styles, tokens, other
components, `states.json`, `design.json`, content). A shared file two picked directions changed
differently is 409 `picks_conflict`, with the files and the directions in `problems`; a taken file
the design changed since that direction started is 409 `merge_conflict`, and the checks apply as
above. One named version is made, the picked directions are `used` and the other open ones closed,
all or none; picking one direction for every screen it changes takes all of it. `also` lists, per
direction, the shared files that change screens nobody picked. A dry run answers the same and the
same refusals, and writes nothing. There is no token, CLI command or MCP tool for it: choosing is an
Admin's, in the browser.

**Removing** a used or closed direction deletes its rows and comments and is recorded in the audit
list (`direction_removed`); the [unused-files sweep](services.md) frees what only it held.

### States that moved

A version may regroup screens: a state goes to another screen, or is renamed, and is drawn as it
was. A state that is new at its place and is drawn the same as a state gone from its own place is
not a change, in Review's Changed list and in Compare variants, and takes that state's
[approval](#approvals-that-carry) along. Nobody pairs them by hand.

**Candidates** come from the files (`domain/moved-states.ts`, `state-words.ts`): each state gone and
each state new is read as the words, values, names, pictures and controls it puts on the page, with
its components, content and `data-when` applied; wrappers, classes and element ids are left out. A
gone state can be a new one when content profiles, themes, sizes and direction match and at least 80%
of the words of the shorter page are on the longer one (the rest is what a style hides, such as a
closed dialog, which the files do not tell). The closest four are kept: the same thing opened first,
then the names, then the words. The differs route answers them under `moved`. A state whose
candidate is not among the four is new.

**Drawn the same** is what [approvals](#approvals-that-carry) mean by it: every content profile,
theme and size, compared by the worker, under the kept name of a comparison with the old state's id
added (`…|viewport|was`). The page draws a new state against each of its candidates. It is the same
when any one is, changed when every one differs, and "not compared" when that cannot be told. A state
its screen no longer has is not a change of that screen while some new state may still be it, or one
it could be is named after it (the same name, or the old screen's): it moved, and if it looks
different it is listed where it is now. A state that is gone altogether lists its screen, as
changed, with no state under it.

## Agents: MCP and the skill

Code: `adapters/http/agents/`. Agents connect to `/mcp` ([api](api.md#mcp),
[security](security.md#mcp)), with a token in a header or by
[signing in](security.md#mcp-sign-in-oauth-21); each tool is one operation above or below, its input the path and
query parameters plus the request schema from `contracts/`.

| Token permission | Tools |
| --- | --- |
| read | `list_projects`, `list_directions`, `read_direction`, `read_design`, `read_outline`, `read_element`, `search_design`, `read_changes`, `read_handoff`, `read_review`, `read_comments_report` |
| edit designs | `create_design`, `edit_design`, `name_version`, `lock_screen`, `unlock_screen`, `start_direction`, `close_direction` |
| comment and decide | `add_comment`, `reply_comment`, `edit_reply`, `edit_comment`, `delete_comment`, `mark_fixed`, `resolve_comment`, `reopen_comment`, `decide`, `clear_decision`, `approve_parts`, `clear_part_approvals` |

- `read_outline`, `read_element`, `search_design`, `read_changes`, `read_review`, `edit_design`, the lock
  tools and the comment tools take an optional `direction`. There is no tool to use or remove one, and
  the skill tells agents not to choose.
- A tool is listed when the token has the permission and the person's role (or the service
  account) allows it on some project; the call is checked on the project it names.
- `read_comments_report` is [comment export](comment-export.md): the screenshots' comments, or
  with `version` or `direction` the design's. Without `comments` it lists them, with their ids it
  answers the Markdown report.
- `read_handoff` answers `handoff.json`, or with `path` one of its files. The skill says how to build from one.
- Uploads, imports and the handoff's .zip are HTTP only.

`GET /api/v1/agent-skill` answers `beetle-design/SKILL.md` for agents without MCP: the
connection, every tool's HTTP operation and an example of each editing operation, written from
the tool list, `operations.json` and the schemas built into the backend, with the installation's
origin.
It has agents make a new design [in folders](design-structure.md), with a small whole design as
the example (`skill-folders.ts`), with the common component names, `variant`, `tone` and `size`, the
three layers of tokens, and how presses, interactions, actors and flows are written.

## Handoff

One named version for whoever builds it: its approved screens (every state approved) and the files behind them. Made when asked for,
never stored. Code: `domain/handoff.ts` (what `handoff.json` says), `handoff-notes.ts`, `handoff-parts.ts` (the files a screen
needs, states that do not load), `handoff-readme.ts`, `handoff-preview.ts`; `application/handoff.ts`; `adapters/http/handoff-routes.ts`, `zip.ts`.

| Route under `/api/v1/projects/{p}/design/versions/{v}` | Answer |
| --- | --- |
| `GET /handoff` | `handoff.json` (`design-handoff-response`) |
| `GET /handoff/files?path=` | One of its `files`: `{ path, text }` |
| `GET /handoff.zip` | All of them, as `<project>-<version>-handoff.zip` |

`v` is a version's name (`v3`) or id. `?screens=all` includes what is not approved. Any role on the project, or a token
with **read**. Refusals: 404 `version_not_found`, `file_not_found`; 409 `not_named` for a checkpoint,
`nothing_approved` for a file or the .zip of a design that has screens, none of them approved (`handoff.json` still
answers). A design [without screens](#a-design-without-screens) is handed off whole.

- A screen's `status` at this version is the first of: `changes` or `fixed` (its [status](review.md#status)); `changed`
  (a state was approved earlier and that did not carry; `at` the oldest such version, `changed` the files that differ
  from it); `later` (a state is approved at a later version, which replaced its earlier approval); `approved` (every
  state is, here or earlier and [carried](#approvals-that-carry); `at` the newest version approved); else `undecided`. Only `approved` ones are included unless asked; the others are in `leftOut`.
  A comment marked fixed with a new place is listed and linked there.
- Changed means the screen's file, a component it places (also through another), its entry in `states.json`, or
  any change to `design.json`, the styles, tokens, content schema or fixtures.
- Files: `README.md`, `handoff.json`, `tokens.css` (written by `contracts/src/tokens-css.ts`, which the frame uses
  too), `tokens/<skin>.tokens.json` for each skin of `design.json` and the version's own under `design/`, only the included screens and the components they place.
- `tokens/<skin>.tokens.json` is in the [Design Tokens format](https://www.designtokens.org/tr/2025.10/format/)
  2025.10 (`domain/design-tokens-file.ts`), for other tools: every token as that skin has it, `color.bg` as
  `color` then `bg`, a pointer still a reference (`{radius.pill}`), and a name that is also a group's as its
  `$root`. Types: `color` (from hex, `rgb()`, `hsl()`, `oklch()`), `dimension` (`px`, `rem`; `0` alone is a
  `number`, inside a shadow `0px`), `duration`, `number`, `fontWeight`, `cubicBezier`
  (also the easing keywords), `shadow` and `fontFamily`. A value with no type there, such as `50%`, and what
  points at it are kept as written under `$extensions`, `io.github.beetlestance.beetle-design`.
- `preview.html` is every included screen live in one file: each state, skin, viewport and content, with why a screen is
  not approved. It asks for nothing, needs no sign-in and opens from disk. `preview` in `handoff.json` is its address
  pattern: `#screen=&state=&skin=&vp=&profile=`, and `bare=1` for the page alone, where `data-ready` on `<html>` holds the address
  drawn and `data-problem` why it could not be. Changing the address draws again. An id the handoff lacks is named, never guessed.
- The page is made by the web build ([preview](web.md#the-preview-webpreview)) and read once at startup from beside the program
  (`BEETLE_DESIGN_PREVIEW_FILE`); the backend does not start without it. A version's data is written in as JSON
  with every `<` escaped.
- `view` is one address pattern for every combination; each state has the `case` to upload its screenshots under, and
  `doesNotLoad` when the element it opens is not in the screen.
- `knownLimits` are the [sorted breaks](#sorted-breaks) that still hold; `comments` those not resolved on
  included screens, at most 500 (`moreComments` counts the rest). No name or email is in the file.
- `notes` are the [builder's notes](#content-kinds-and-sets) on the included screens: `{ id, text, fields, screens }`,
  worked out from the version's `content.schema.json` and the fields each screen and its components bind, with kinds
  judged on the screen's own content (its `ideal` profile, else its first). The README lists each under Notes for the
  builder. Optional in the schema, so a handoff without it still reads; `[]` when there is none.
- The same version, decisions, comments and sorted breaks give the same bytes, on one release: a later one may draw the preview anew.

Uploads name the version they were built from (`design=v3`, [uploads](uploads.md)); it is kept with the revision, and
[Compare with design](web.md#design-and-implementation) uses it.

## The files an app takes

What `beetle-design sync` ([cli](cli.md#sync)) writes into the app's own repository, from a named version:
`tokens.css`, and `components/<name>.css` for each [component](#components), pattern, layout or screen's own component
whose own `<style>` has a rule. One name is one component, whichever folder it is in, and saving refuses two of one
name, so no two write one file. Markup is not
exported, and neither are the shared styles of `styles/`. Code: `contracts/src/{tokens-css,component-css,
scoped-selector}.ts`, `domain/{app-files,app-component-files}.ts`, `application/{app-files,app-component-files}.ts`,
`adapters/http/design-app-routes.ts`.

`POST /api/v1/projects/{p}/design/app-files` takes `{ version?, components?, files: [{ path, sha256 }] }`
(`design-app-files-request`), where `files` are the checksums the app holds, and answers
(`design-app-files-response`) the version's `files` with their text and SHA-256, the `format`, and in `known`, for
each checksum sent that a named version has, `from` (the newest one with those bytes) and `changedIn` (the named
version after it). One not listed is from none. Without `version` it is the newest named one: the approved design,
whatever its states' decisions say. Any role on the project, or a token with **read**; it changes nothing.

Components' files, and what is known of their checksums, are answered only with `components: true`. A command from
before them does not send it: it is answered `tokens.css` alone, and names the component files it finds as not the
design's, without touching them.

`tokens.css`:

- A token `color.bg` is `--color-bg`.
- `:root` has the values for every theme and those of the default one, the first skin in `design.json`.
- Each theme, the default too, is under `[data-theme='<skin id>']`, on the root or on any part of the page.
- A theme with the id `light` or `dark` that is not the default also applies under
  `prefers-color-scheme` while the root has no `data-theme`.
- A skin that `tokens.json` has and `design.json` does not name is left out.
- A token a theme does not give keeps what `:root` says.

A value that could reach past its declaration (an open string or bracket, a comment, `;{}` outside a string,
`<`, `>`, a line break) is not written: 422 `unsafe_token` for that version, and no checksum is from it. A
handoff's `tokens.css` is another file, under `data-skin`, as the frame draws.

`components/<name>.css` holds the component's `<style>` as the frame [scopes it](#components). Every selector's
last part, nested ones too, gets `:where([data-bd="<name>"])`, which adds no weight; `@media`, `@supports`,
`@container` and `@starting-style` are kept and any other at-rule is left out; `data-skin` in a selector is written
`data-theme`. Comments go, each declaration is on one line, and `var()` names are those of `tokens.css`. An
attribute on each element was chosen over `@scope`: it means what the frame's stamp means, where a scope from the
component's root would reach into the components it places and into its slots, would not match the root itself,
and needs newer browsers.

What the app's markup needs:

- `data-bd="<name>"` on every element of the component's own template. Not on the components it places or on what
  fills its slots: those carry their own component's name, or none.
- `data-prop-<property>`, `data-open` and whatever else the rules select on, as the frame would set them.
- `data-theme` on the root, where a component has a rule for one theme.
- The design's shared styles (`styles/`: the reset, the font, shared classes, `@keyframes`), which the components
  build on and `sync` does not write.
- `tokens.css` first, then the shared styles, then the component files in name order, as the frame applies them.

The server has no browser to parse CSS, so it takes only what reads one way: a `<style>` with an open string,
comment, bracket or block, a stray `;` or `}` outside a rule, an empty part in a selector list, rules more than
16 deep, a `url()` that is not `data:` or `#…`, `image-set()`, or a file over 512 KiB (8 MiB together) is refused
with 422 `unsafe_style`, naming the design's file, and no checksum is from it. `--only tokens` still works.

**Format.** The same design files give the same bytes on every release: a file names no
version, project or date, so a version that changes nothing in it changes no byte. The first line says the format, now
`1`. A format is never changed. A change is a new number: `appFormats` keeps every earlier one, so a file in an
old format is still told by the version it is from ("in an older format"), never as edited here, and `sync`
writes it anew.

The checksums are not stored. A version never changes, so the backend keeps in memory, in bounded caches: which
design files each named version has for `tokens.css` and what they sum to (1 MiB each); each component's file by
the hash of its source, which most versions share (4 MiB); and for each project the newest named version that has
each source (4 MiB). A request reads the list of the project's named versions; a repeated one reads nothing else but the
asked version's file list. After a restart the first request reads each named version's file list (once for the
tokens, once for the components) and each component source it needs once.

## Comments and decisions

A comment may belong to a [direction](#directions) (`design_comments.direction`); what follows is
then about that direction's comments, which no list, count or handoff of the design's includes,
and there are no decisions or sorted breaks.

Per item, stored one row each (`design_comments`, `design_decisions`), not as a `review.json`
file (decision 014). Code: `domain/design-review.ts`, `application/design-review.ts`,
`ports/design-review-store.ts`, `adapters/{sqlite,postgres}/design-review-store.ts`,
`adapters/http/design-review-routes.ts`; shapes `design-comment`, `design-decision`,
`design-review-response` and the `design-*-request` schemas. Credentials are those of the
[editing API](#editing-api-agents): a token is an agent acting for its person and alone (with `fix`) may mark
fixed, a browser session is the reviewer.

A comment is `{ id, screen, state, version, element: { file, id, fx, fy }, look: { skin,
viewport, profile, browser? }, component?, variant?, text, status, at, by, resolution?, reopenedAt?, reopenedBy?, resolvedAt?, resolvedBy?, history? }`;
`resolution` is `{ note, version, place?, at, by }`; `version`
is the version it was made on (a checkpoint is allowed), `fx` and `fy` the 0..1 offset inside
the element, `browser` what drew it ("Chrome 142 on macOS"; none on comments made before 0.26.0). A decision is `{ screen, state?, decision, version, comment?, decidedAt, decidedBy }`; `decision` is
`approved`, and `changes` with its `comment` only in what was stored before 0.32.0. With `state` it is
that state's; without, the whole screen's, which covers the states the screen had at `version` (a state
added since is not covered). Every decision stored before states were approved one by one is such a
whole screen's. A review answers one decision for each state instead, a whole screen's repeated with
`state` for each state it covers, so that no reader has to know which states that version had. In
`design_decisions`, keyed by `(project_id, screen)`, a state's row is under
`screen/state`.

### Sending a comment again

A new comment may name its own `id` (`c` and 12 hex digits), and a reply one (`r` and 12), which its history step
keeps. The page does, one for each attempt, so that sending again after a lost answer adds nothing. A comment saved
under that id by the same writer, in the same design or direction, is answered as it is, also when the text sent now
differs: the page then edits its comment or reply as usual, so a comment that is fixed or resolved by then, or a
reply on a resolved one, is refused and the words stay in the box. An id that is another writer's, or another
place's, is refused. The comment's key, `(project_id, id)`, holds this, and each check runs in the transaction of
the write. Choosing another element or variant before sending again makes another comment. Left out, as by the
command line and MCP, the installation chooses a comment's id and a reply has none.

### Comments on a component

A comment with `component` (a name) is said once, of the component, wherever it is used. Its
`element.file` is `components/<component>.html`, and `variant`, only beside it, says which kind was
looked at: the properties that tell it apart, such as `kind=quiet`. `screen` and `state` are still
required, and say only where the drawing it was made on took its content from (for a component
nothing uses, the entry screen). It takes no `move`, which is between screens: a request with both is
refused. It counts on no screen or state, so it changes no status and ends
no approval. `?screen=` gives it with each screen that draws the component. `gone` names it when the
component's file no longer has the element (`missing: "element"`). A handoff lists it when an
included screen places the component. Nothing is migrated: rows hold the comment as JSON. A release
before this one reads such a comment as one on its `screen`, and holds it against that state.

Routes under `/api/v1/projects/{p}/design`:

| Route | Who | Answer |
| --- | --- | --- |
| `GET /review?screen=&version=` | Agent, owner, Viewer | `{ comments, decisions, sorted, people, statuses, stateStatuses, lapsed, lapsedStates, parts, partChanges, mixedChanges, gone, you }`, comments oldest first, optionally one screen's. `parts`, `partChanges` and `mixedChanges`: [approving components and pages](#approving-components-and-pages) |
| `POST /comments` `{ screen, state, version, element, look, text }` | Reviewer | 201 the comment, `open` |
| `PATCH /comments/{id}` `{ text }`, `DELETE /comments/{id}` | The author, Reviewer or above | The comment; 204 |
| `POST /comments/{id}/fix` `{ note, version, place? }` | Agent | `open` or `reopened` → `fixed` with `resolution` |
| `POST /comments/{id}/resolve`, `/reopen` `{ text? }` | Reviewer | `fixed` → `resolved` (stamps `resolvedAt`, `resolvedBy`) or `reopened` (stamps `reopenedAt`, `reopenedBy`; `text` is what is still wrong); `resolve` also takes the caller's own open comment |
| `POST /comments/{id}/reply` `{ text }` | Reviewer | A comment that is not resolved gets a reply; the status stays |
| `PATCH /comments/{id}/reply` `{ kind, at, text }` | The reply's writer, Reviewer or above | [New words](review.md#history) for that `replied` or `reopened` step. 403 `not_author`, 404 `reply_not_found`; 422 once resolved or when two steps match |
| `PUT /decisions/{screen}` `{ decision: "approved", version, state? }` | Reviewer | The decision, replacing that state's; without `state`, every one the screen has |
| `DELETE /decisions/{screen}?state=` | Reviewer | 204, also when there was none; without `state`, every one the screen has. Withdrawing one state of a whole screen's decision turns it into one for each other state it covered (409 `review_changed` if it changed meanwhile) |

Rules:

- Each comment keeps its [history](review.md#history); `handoff.json` and its README list it for the
  comments not resolved, saying only whether a person or an agent did each step.
- `statuses` is each screen's [status](review.md#status) at the head, or at `version`, and `stateStatuses` each
  state's by screen; `lapsedStates` the states by screen whose
  [approval does not carry](#approvals-that-carry) there, and `lapsed` the screens with one; `gone` lists the comments
  whose screen or element the head lacks, as `{ comment, missing: "screen" | "element" }`. A
  fixed comment with a `place` is listed there, and counts and is filtered on both screens: the one it
  was made on and that one.
- The installation makes the id and stamps `at`, `by` and the other stamps. A comment is edited
  or deleted only by its author (403 `not_author`) and only while `open` or `reopened`; a
  deletion also removes sorted content breaks that name it and writes the audit row
  `comment_deleted` without the text. A token is not the person it acts for. Comments are never
  moved. At
  most 50,000 on the design and on each direction;
  `text` and `note` up to 4,000 characters.
- A comment is refused (422 `comment_refused`, with `problems`) when its version is not this
  design's, `states.json` in that version lacks the screen or state, `element.file` is another
  screen's, or that file has no element `element.id`. `look` is kept as sent.
- A fix's `place` is `{ screen, state, element: { file, id } }`, checked like a comment's anchor
  against the version the fix names.
- A status step that the status does not allow, or a fix naming another design's version, is
  422 `comment_refused`; an unknown comment 404 `comment_not_found`.
- A decision needs a named version (409 `not_named`, "Decisions are for named versions.") that
  has the screen, and the state when one is named. `changes` is refused (422 `decision_refused`) with the words to add a comment
  instead.
- The wrong credential for a write is 403 `agent_only` or `reviewer_only`; a Viewer's write is
  403 `forbidden_role`.

### Pages of a review

`GET …/design/review` with neither `limit` nor `cursor` answers everything, as the web page needs.
With either, `comments` and `decisions` are one page of a single sequence, `limit` items in all (1
to 200, default 50): comments not resolved (open, reopened and fixed), oldest first; then resolved
comments; then decisions by screen and state. So once a page holds a resolved comment or a decision,
every unresolved comment has been given. `total` counts both lists and `next` is passed back as
`cursor`; null on the last page; 400 `invalid_cursor` for anything else. With `screen`, the lists and
`total` are that screen's. `gone` and `people` follow the page; `statuses`, `stateStatuses`, `lapsed`,
`parts`, `sorted` and the rest are the same on every page.

The cursor names the last item given, so comments added or removed do not shift the next page. A
comment reopened or added while reading can fall before the cursor: read again from the start to see
it. The server still reads the whole review to work out the statuses and then cuts the page from it,
so paging bounds the answer, not the server's work.

`read_review` and `beetle-design design review` ask for pages of 50 unless given `limit`.

## Asking again

An open Review asks for `GET /design/review` when the [live stream](services.md#live-updates) says
something changed, and every few seconds while it is down. The answer has an `ETag` and
`Cache-Control: private, no-cache`: the browser keeps it, sends the tag back before using it again,
and gets 304 with no body while nothing changed. The page sees a 200 either way.
`application/review-stamp.ts` makes the tag without making the answer, from: the server's start,
what is asked (project, direction, screen, version) and by whom, the head version's id, the stored
comments, decisions, sorted breaks and part approvals, the names of the people in them, and the
comparisons `design_results` holds (rows, bytes and last use; only the design's own review reads
them, and no other kind of result). A new
input to the answer is added there too.

## Approving components and pages

A component, and each page of the Stylesheet section, is approved and withdrawn as a state is, at a
named version. The pages are those of the [Stylesheet](web.md#stylesheet): **Colours** (`color.*` tokens), **Type** (`font.*`, `text.*`, `type.*`), **Spacing**
(`space.*`, `spacing.*`), **Radius** (`radius.*`), **Shadow** (`shadow.*`), **Motion** (`motion.*` and the
`@keyframes` of `styles/motion.css`), **Icons** (`components/icon.html`, when it has kinds; `icon` is then
not approved as a component; its [kinds](#kinds) keep a change to one icon from the screens that do
not draw it), **Brand** (the files whose template says `data-piece="brand"`, and the `color.brand-*` tokens) and
**Artwork** (the files whose template says `data-piece="artwork"`). Any other
`<template data-piece>` is never approved by itself.

| Route under `/api/v1/projects/{p}/design` | Who | Answer |
| --- | --- | --- |
| `PUT /approvals` `{ version, components?, pages?, interactions?, alone?, states? }` | Reviewer | `{ approvals }`: every one named, or none (422 `decision_refused`, `problems`; 409 `not_named`) |
| `DELETE /approvals?components=a,b&pages=c&interactions=d` | Reviewer | 204, also where there was none |

**What an approval covers**, and so what ends it: a component's own file and the pieces it draws
(not the components it places, which have their own, nor tokens or `styles/`); a page's tokens or
files. [Where a press leads](#where-a-press-leads) is in none of them. No browser
comparison carries it: any other change to what it covers ends it. Components that share
`<template data-sheet="…">` are stored one by one; the viewer sends them together, and a sheet reads
approved only when all are.

The review answers `parts`: every component and page of the version on view with its status
([status](review.md#status): its approval, and the comments on the component, or on the page, also
those on `icon` or on the artwork), its `approval` and, where that no longer holds, `changed`, the
files or tokens that differ. An open comment does not block an approval; the viewer asks first.

**States that only they changed.** A state's approval that does not [carry](#approvals-that-carry)
is held against the version it was made at, on the server (`application/part-approvals.ts`,
`domain/design-units.ts`): with the changed components and pages put back as they were then, the
state must be made of the same text as then. Put back are a component's own file, the icon or
artwork files, or a page's tokens; never a piece. Only the state's own entry in `states.json` is
compared, so a state added beside it does not count. Those that make the difference are its `by`.
Once each of them is approved as the version has it (`needs` is empty), the state's approval holds
there. An approval made with `alone` (the viewer's **Only Button**) settles no state: the part stays
in `needs` of every state it changed, and each needs its own approval. Where a state's approval holds,
it counts as approved on Home and in the handoff. A state changed any other way too needs its own approval, also where that other change
would by itself have been found the same by comparison. A state never approved stays so. Nothing is
stored for the states: withdrawing a part's approval, or changing the part again, asks for them
again. `review` answers these in `partChanges`.

**States that something else changed too.** Every other state whose approval waits, on a screen that
draws a component or page changed since, is in the review's `mixedChanges`
(`application/mixed-changes.ts`), by screen and the version approved: `by`, those parts, and
`beside`, what else differs there (shared styles, the screen's markup, pieces, components that are
gone, content, themes or sizes, the screen's entry in `states.json`). It says what may have
changed the state, not that it did. Approving a part can take such states along: `states` in `PUT /approvals`
stores an ordinary decision for each, all or none, with the part's time. `DELETE /approvals` takes
back the decisions of the parts' own action with them, and each of those states has again the decision that action
replaced, if any. A state only parts changed, one of which is gone from the
version, is here as well, since nothing can approve that part.

Stored in `design_part_approvals`, one row per `component/<name>` or `page/<id>`. `alone` is in the row's JSON, so it needs no step; a row without it settles as
before, and a release before `alone` reads such a row as one that settles. A state approved along with a part keeps up to
five decisions it replaced in its row's `before`, newest first (`adapters/decision-rows.ts`); only the store reads them.

## Approving interactions

An interaction is one screen's click: a press of a screen and the screen it takes to, or `back`, named
`screen.press.to` (`contracts/src/interactions.ts`). One press that goes to two screens in two states is two
interactions; an exit of one screen and the other's enter are one. It is approved and withdrawn at a named
version through the parts' routes: `PUT /approvals` takes `interactions`, and `DELETE /approvals` takes
`interactions=a,b`. An interaction that waits makes no screen or state less approved: Home, Matrix and the
handoff count states only.

A flow has no approval of its own: it is approved while every interaction its steps make and every state it goes
through is. Review's **Approve flow** sends those that wait in one request, `interactions` with `states`.
Withdrawing takes back the states approved in the same action once no interaction of that action is left; each then
has again the decision it had before.

`GET …/versions/{v}/ways` lists under `interactions` those whose control a state draws, and those with `by`,
each with the states it can start in. The review answers `interactions`: each approved one as the version on view
has it, `changed` where the approval no longer holds. A direction has none.

**What an approval covers**: where the interaction leads (its target and each outcome's, as places) and how its
motion looks: the keyframes of `<motion>` and `<motion>-out` and `motion.move` and `motion.ease`, with tokens
resolved for each skin (`domain/interaction-looks.ts`). A renamed motion or file, a moved rule, reformatted
JSON or a changed drawing of either screen ends nothing. A press that comes to lead to another screen is
another interaction, and it is listed as changed. The approval keeps a hash of this, so no older version is
read to hold it.

Stored in `design_part_approvals`, one row per `interaction/<name>`, with no schema step. A release before
this one reads the same database and takes no notice of these rows.

## Sorted breaks

[Break UI](web.md#break-ui) finds what content breaks a screen in the reader's browser, a word cut
in the middle by a narrow box among it; what a person says of one is kept here, one row each (`design_sorted`), beside the comments and through the same
code. `{ id, screen, field, problem, value, size?, choice, comment?, limit?, schema, also?, says, version, browser?, at, by }`:
`problem` is the rule that broke (`rule:value` for a value without a size), `size` the smallest that breaks it, `says` the problem in words, `browser` where it was seen.

| Route | Who | Answer |
| --- | --- | --- |
| `POST /sorted` | Reviewer | 201 the sorted break, replacing what was said of the same screen, field and problem |
| `DELETE /sorted/{id}` | Reviewer | 204, also when there was none; a bug's comment stays |

- `choice` is `bug` (needs `comment`, one of the screen's), `expected`, or `never`: the product cannot send
  it, and `limit` is the `maxLength` or `maxItems` that would say so. The schema is not changed.
- `also` (at most 200 `{ field, schema }`) is every other field a finding of several stands for. The
  viewer always sends it, empty for a finding of one field; an entry without it is from before and
  holds as it did. A handoff's `knownLimits` has a line for each field whose schema still matches.
- Refused (422 `sort_refused`, with `problems`): a version that is not this design's, a screen or a field
  that version lacks, a comment that is missing or not the screen's; or more than 5,000 a design.
- An entry is an answer from its time: it stays when a later version holds the value. `schema` is the viewer's fingerprint of the field's schema without its prose, stored as sent. The viewer
  decides what still holds ([web](web.md#sorting-what-breaks)).

## Approvals that carry

An approval is made at a named version, and carries state by state. At a later version a state's holds
while nothing its screen is made of changed ([which screens differ](#which-screens-differ), from the
approved version), or while every drawing of that state was compared by the worker and found the same:
every content profile, theme and size, under the [kept](#kept-results) name `s|COMPARE_RUN|before|after|screen|state|profile|skin|viewport`
(`contracts/src/results.ts`; `before` and `after` are hashes of what the screen is made of in each).
Only the worker's current generation counts. Legacy browser results cannot establish approval. The same means
nothing a person could see differs ([what counts](web.md#approvals-and-what-can-be-seen)).
A change that is hidden in the state (below) does not end it: the drawings look the same.
It does not hold when the screen's content profiles, themes, sizes or direction differ, when the state
is gone (unless it [moved](#states-that-moved)), when one comparison said they differ, or while one
is missing. Other states changing, being
added or being removed does not end it. The installation decides
(`application/carried-approvals.ts`), from comparisons written through the private worker socket. The statuses, Home's counts and the handoff all ask it; where an approval
does not hold, the state is as if it had none (`lapsedStates` in the review). An agent asking for a
handoff before comparisons finish can get `changed` for the screens whose files changed.

**A moved state** ([states that moved](#states-that-moved)) takes the approval of the state it was,
by the same comparisons, decided in `application/moved-approvals.ts`. Of the states it could be, one
approved must be drawn the same and each one not approved must be drawn differently; one not compared
yet leaves it waiting, and while only a candidate other than the closest is approved and none is
found the same, nothing is said. While it waits, a state with no approval of its own (one added
since, which may prove to be new) is undecided and is not in `lapsedStates`: nobody is asked to
approve it "again". A whole screen's approval covers only the states the screen had at its version,
so such a state takes one only by being drawn the same as a state gone from its place. An old approval spoken against since (a comment on that state) is
not one. Nothing is stored for the new place: the review answers list the approval there with the
version it was made at, so it holds, waits and counts like any other. A place's own approval wins
while it holds, or when it is the later. Withdrawing at the new place also removes the approvals at
the places it was found drawn the same as, at the head or the last named version. Comments do not
move: those of a screen that is gone are listed as such.

On the page, the foot of the review panel says a carried approval with its version and `· unchanged`, and **Undo**.
A state whose approval did not carry is listed as "changed" where it differs from what was
approved and "approve again" where not ([the Screens line](web.md#the-screens-line)), and the panel
says what changed. While its state is being compared the panel says "Approved at v1, comparing
with v2", and Home counts it apart ("2 approvals not compared yet"; a project's `comparing`), not as
not decided. Somebody who may approve has to open the design for that comparison to be made.

### Where a press leads

Where a press leads (`interactions.json`, `flows.json`) draws nothing and is in no screen's markup,
so changing it changes no screen and its approvals carry. A press's name is markup like any other: a
renamed one changes the screens that write it.

`GET /design/versions/{v}/differs?against=` answers the screens made of something else than in
`against`, each with both hashes: what the worker compares; and under `moved` the states that may have
[moved](#states-that-moved) there, each with what it was before. With `direction={d}`, `{v}` is that
direction's checkpoint and `against` the design's version.

**What may have changed is known before anything is drawn.** The worker first sorts every state of these
screens by what its drawings read in each version (`worker/src/by-source.ts`). One that reads the same is
the same, and is stored so at once. A screen's `d|COMPARE_RUN|before|after|screen` then says that it was
sorted: each of its states with no comparison yet may differ, and the page lists it. Drawing them follows,
and settles each. A state whose drawings look the same is asked once more, for every element's final styles
and text (`web/frame/seen-styles.ts`): where those differ its result has `hidden: true`. Something in it
changed, but it is covered, scrolled away, cut off or shown only on hover. Results from before 0.113.0 do not say so.

When the screen hashes differ, carrying an approval requires matching worker comparisons
for that state. The server caches up to 4 MiB of pair summaries without retaining version
files or parsed markup.

## Kept results

What the worker found on a design is kept, so nobody who sees the project finds it again
(`design_results`, `application/design-results.ts`, `ports/result-store.ts`): a check of one
combination or whether it loads (`c|`), a screen's Break UI run (`b|`), for the Changed list a comparison of two
drawings (`s|`) and that a screen's states were sorted (`d|`) and, for Styles in use, what one drawing uses (`u|`). Each is a name that stands for everything it came from, the browser that found it
and the result (`contracts/schemas/design-results.schema.json`); the same name is the same result in
any version.

- `POST /design/results/find` with `{ "names": [...] }` (at most 12,000) answers those kept: any
  role, and a token with read. Reading counts as a use, noted at most once a day.
- A signed-in reader can request missing results at
  `POST /design/versions/:version/analysis`. The backend selects the files and stores
  validated results under private names. Only board marks accept temporary fixture values.
  Those marks are never stored. Break UI streams progress and saves completed runs.
  Public comparison names map to private `w|` rows. Other worker findings use the
  `worker:` prefix. Lookups include `comparing: true` while comparison work remains.
- A project keeps at most 30,000 results and 64 MiB, the least recently used dropped first, and
  none unused for 180 days; dropping happens with a write. They go with the project.
- MCP has no tool for them.

## Sample design

At startup, unless `BEETLE_DESIGN_SAMPLE=off`, the backend installs `/app/sample-design`
(`BEETLE_DESIGN_SAMPLE_DESIGN_DIR`, the repository's `backend/sample-design/`: the Mossy app's
three screens [as folders](design-structure.md), the example of the layout: components under common names, the
product’s own rows and bar as patterns, the three token layers, its interactions and two flows, **Comment on a task** and **Check notification settings**) as project `_design`, named version v1, through the same checks. Marker
`data/backend/sample-design-installed`: a removed sample design is never put back. While its
newest version is still the installation's own, a release whose sample files differ adds them as
the next named version; once anyone else adds a version, it is kept as it is, and so is a sample from before 0.91.0. A refusal warns and
startup goes on.
