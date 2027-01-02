/* The skill's part on making a design: its folders, a state as a record and a small whole example
   (docs/system/design-structure.md). */

/** A whole design, small; its files go to create_design as they are. */
export const exampleFiles: readonly { path: string; text: string }[] = [
  {
    path: 'design.json',
    text: `{ "name": "Mail", "entry": "inbox",
  "skins": [{ "id": "light", "label": "Light" }],
  "viewports": [{ "id": "phone", "label": "Phone", "width": 390, "height": 844 }],
  "profiles": [{ "id": "ideal", "label": "Ideal" }] }
`,
  },
  {
    path: 'tokens.json',
    text: `{ "all": {
    "space.4": "16px", "radius.pill": "999px",
    "radius.control": "{radius.pill}", "space.inset.control": "{space.4}",
    "button.corner": "{radius.control}" },
  "skins": { "light": {
    "color.bg": "#ffffff", "color.ink": "#1c1c1c",
    "color.accent": "#2e6b57", "color.on-accent": "#ffffff" } } }
`,
  },
  {
    path: 'content.schema.json',
    text: `{ "type": "object", "properties": {
  "title": { "type": "string" }, "none": { "type": "string" },
  "clear": { "type": "string" }, "back": { "type": "string" },
  "messages": { "type": "array", "maxItems": 50, "items": { "type": "object", "properties": {
    "subject": { "type": "string", "maxLength": 200 } } } } } }
`,
  },
  {
    path: 'locales/en/common.json',
    text: `{ "back": "Back" }
`,
  },
  {
    path: 'locales/en/inbox.json',
    text: `{ "title": "Inbox", "clear": "Clear all", "none": "No messages." }
`,
  },
  {
    path: 'styles/base.css',
    text: `body { margin: 0; background: var(--color-bg); color: var(--color-ink); }
`,
  },
  {
    path: 'layouts/page.html',
    text: `<template><main class="page"><slot name="content"></slot></main></template>
<style>.page { padding: var(--space-4); }</style>
`,
  },
  {
    path: 'components/button.html',
    text: `<template>
  <button type="button" class="button" data-press="prop:press"><slot name="label"></slot></button>
</template>
<style>
  .button { min-height: 44px; padding: 0 var(--space-inset-control); border-radius: var(--button-corner); }
  .button[data-prop-variant='solid'] { background: var(--color-accent); color: var(--color-on-accent); }
</style>
`,
  },
  {
    path: 'patterns/message-row.html',
    text: `<template><li class="message-row"><button type="button" data-press="open-message" data-text="subject"></button></li></template>
<style>.message-row { list-style: none; }</style>
`,
  },
  {
    path: 'screens/inbox/index.html',
    text: `<ui-page data-id="page">
  <div data-id="content" slot="content">
    <h1 data-id="title" data-text="title"></h1>
    <slot name="body"></slot>
  </div>
</ui-page>
`,
  },
  {
    path: 'screens/inbox/views/list.html',
    text: `<ul data-id="list" data-each="messages"><ui-message-row data-id="row"></ui-message-row></ul>
<ui-button data-id="clear" variant="solid" press="clear-all">
  <span data-id="clear-words" slot="label" data-text="clear"></span>
</ui-button>
`,
  },
  {
    path: 'screens/inbox/views/empty.html',
    text: `<p data-id="empty" data-text="none"></p>
`,
  },
  {
    path: 'screens/inbox/data/default.json',
    text: `{ "messages": [{ "subject": "Lunch on Friday?" }, { "subject": "Your invoice" }] }
`,
  },
  {
    path: 'screens/inbox/data/one.json',
    text: `{ "messages": [{ "subject": "Lunch on Friday?" }] }
`,
  },
  {
    path: 'screens/inbox/states.json',
    text: `{ "profiles": ["ideal"], "show": { "body": "views/list" }, "states": [
  { "id": "ready" },
  { "id": "one-message", "data": ["one"] },
  { "id": "empty", "show": { "body": "views/empty" } } ] }
`,
  },
  {
    path: 'screens/inbox/interactions.json',
    text: `{ "on": {
  "open-message": { "target": "message.open" },
  "clear-all": { "target": "empty" } } }
`,
  },
  {
    path: 'screens/message/index.html',
    text: `<ui-page data-id="page">
  <ui-button data-id="back" press="go-back" slot="content">
    <span data-id="back-words" slot="label" data-text="back"></span>
  </ui-button>
</ui-page>
`,
  },
  {
    path: 'screens/message/states.json',
    text: `{ "profiles": ["ideal"], "states": [{ "id": "open" }] }
`,
  },
  {
    path: 'interactions.json',
    text: `{ "on": { "go-back": { "target": "back" } } }
`,
  },
  {
    path: 'flows.json',
    text: `{ "flows": [
    { "id": "read-a-message", "name": "Read a message", "start": "inbox", "actor": "member",
      "steps": ["open-message", "go-back"], "ends": "inbox.ready" } ],
  "actors": [
    { "id": "member", "name": "Member", "start": "inbox" },
    { "id": "guest", "name": "Guest", "start": "inbox.one-message",
      "instead": { "inbox.ready": "inbox.one-message" } } ] }
`,
  },
];

const example = exampleFiles.map(({ path, text }) => `=== ${path}\n${text}`).join('');

export const layoutGuide = `## Where each file goes

Every design has these folders and no others. HTML holds structure, CSS looks, JSON words and data, and pictures
are files. Write each thing in its own small file, at its own path:

\`\`\`
design.json                      name, entry screen, order of the screens, skins, viewports, profiles
tokens.json                      colour, type, space, motion
content.schema.json              every field, its kind and its real limits
interactions.json                presses that lead to the same place on every screen
flows.json                       journeys and actors
fixtures/<profile>.json          content of one profile, only where profiles differ
locales/en/common.json           words of several screens
locales/en/<screen>.json         words of one screen
styles/<name>.css                only what is global: reset, base, motion
components/<name>.html           one common control: its template and its own <style>
patterns/<name>.html             one piece of the product that several screens use
layouts/<name>.html              one page frame with named places
assets/<name>.svg                one picture (or .webp, .png)
screens/<screen>/
  index.html                     the layout and what every state has, with a <slot> for each part that changes
  states.json                    one short record for each state
  interactions.json              where this screen’s presses lead
  views/<name>.html              one part a state can show
  dialogs/<name>.html            one dialog or menu of this screen
  components/<name>.html         one component only this screen places
  data/default.json              sample data
  data/<name>.json               only what differs from default
\`\`\`

Names are lower case with dashes. Any other path is refused, \`screens/<screen>.html\` too. A design that already keeps
components one folder down (\`components/<group>/<name>.html\`) stays that way; do not start one so.

What to write, for the usual work:

| To add | Write |
| --- | --- |
| A screen | \`screens/<screen>/index.html\`, \`states.json\`, a file in \`views/\` for each part that changes, \`data/default.json\`, \`interactions.json\`, and its words in \`locales/en/<screen>.json\`; then its id in \`screens\` of \`design.json\`, if that is there |
| A state with other words or numbers | \`data/<name>.json\` with only what differs, and a record in \`states.json\` |
| A state that shows something else | A file in \`views/\` or \`dialogs/\`, and a record in \`states.json\` that names it |
| A control | \`components/<name>.html\`, its CSS in the same file |
| A piece several screens use | \`patterns/<name>.html\` |
| A piece one screen uses | Its \`views/\` file, or \`screens/<screen>/components/<name>.html\` when it repeats |
| Words | \`locales/en/\`, never the HTML |
| A colour, size or speed | \`tokens.json\`, never a value in CSS |

Never put a whole screen, several components or several parts in one file, and never put a component’s CSS in
\`styles/\`. Before writing, \`read_outline\`: use the component, pattern or token that is there.
`;

export const foldersGuide = `## Creating a design

A design has [this layout](#where-each-file-goes) from the first file. \`create_design\` takes the files as \`[{ "path", "text" }]\` and makes version v1.

- \`design.json\`: name, entry screen, skins, viewports and content profiles.
- \`tokens.json\`: values per skin and for all skins ([Tokens](#tokens)). \`interactions.json\` and \`flows.json\`:
  [Prototype](#prototype).
- \`content.schema.json\`: every field, its kind and its real limits. \`locales/en/common.json\` holds words several
  screens use and \`locales/en/<screen>.json\` one screen's, bound with \`data-text\`.
- \`styles/<name>.css\`: only what is truly global (reset, body, headings, focus, motions), tokens only.
- \`layouts/<name>.html\`: a page frame written like a component, with a \`<slot name>\` for each place; a screen places it
  by its name, \`<ui-page>\`.
- \`components/<name>.html\`: the common controls ([Components](#components)).
- \`patterns/<name>.html\`: the product's own pieces used by several screens, made from components. A pattern may use
  components and patterns; a component may not use a pattern. Names are unique across components, patterns, layouts
  and screens' own components.
- \`assets/<name>.svg\`, \`.webp\` or \`.png\` (the last two as base64 in \`text\`), shown with
  \`<img src="assets/leaf.svg" width="40" height="40" alt="">\`. Never a \`data:\` address.
- \`screens/<id>/\`: \`index.html\`, what every state has, with \`<slot name="body"></slot>\` where a part goes;
  \`views/\` and \`dialogs/\`, one file per part; \`data/default.json\`, the sample data; \`states.json\`; and
  \`interactions.json\`, where this screen’s presses lead.
- \`screens/<id>/components/<name>.html\`: a component only this screen places; its name is unique in the design.

A complete small design:

\`\`\`
${example}\`\`\`

### A state is a record

\`{ "id": "findings-none", "show": { "panel": "views/findings" }, "data": ["no-findings"], "open": "m1/menu" }\`

- Only words or numbers differ: give \`data\`, a file in the screen's \`data/\` with only what differs from \`default\`.
- Another part is on screen, or a dialog this screen has is open: name its file in \`show\`. \`null\` empties a place.
- A menu or dialog a component draws is opened: give its address in \`open\`.
- Never add hidden HTML for a state. Only what a state shows is on its page, so \`data-when="state:…"\` and
  \`data-mark-*\` are refused in a screen’s files (a list’s \`data-when="empty:messages"\` stays).
- A dialog or menu that opens is a state too: an interaction leads to it.
- \`profiles\`, \`group\` (the heading the screen is listed under), \`show\` and \`data\` beside \`states\` hold for all of them.

### What a screen needs

Saving refuses a screen that breaks one of these:

- No text or sample data in the HTML: words come from \`locales/\` or the data.
- No \`style\` attribute. A sample size is a number from the content: \`data-vars="card.size"\` sets
  \`{ "width": 320 }\` as \`--width\`, for \`calc(var(--width) * 1px)\`.
- No \`data:\` picture, and no \`data-when="state:…"\` or \`data-mark-*\`.
- A \`data-id\` is unique in the screen's folder. Comments give an element's file as \`screens/inbox.html\`: that short
  name means the whole folder, and edits by \`id\` and \`read_element\` take it too and find the file. \`writeFile\`,
  \`replace\` and \`deleteFile\` take the real path.

### Suggestions

Advice for a new design, not enforced. Follow the design's own ways where it has them, and never change an existing
design only for these.

- Use the element that means it: \`header\`, \`nav\`, \`main\`, \`dialog\`, \`ul\`, \`button\`. Give each wrapper a job: layout,
  meaning, scrolling, clipping or an anchor.
- Keep a component's CSS in its file, and one job in a file; one that passes 200 lines often holds two.
- Prefer a class on the part that changes to \`body:has(…)\`.

Checks warns, with the public source of each, of more than 1,400 elements on a page, pictures without a size or loaded
unseen, large \`data:\` pictures, motion of positions or sizes, rules that match nothing or are written twice,
\`!important\` and \`style\` attributes.

\`beetle-design design checks [version] --project PROJECT\` lists what the Checks page lists, each with its screen,
state and element or file and line. It draws nothing and says which states were never checked, which opening Checks
finishes: a list it calls incomplete is not a clean one.

Read the installation’s sample, project \`_design\`, for a bigger example, when it is there
(\`GET /api/v1/projects/_design/design/versions/head/files\`). A refusal names each file and line in
\`problems\`. With the files in a folder, \`beetle-design design create FOLDER --project PROJECT\` sends them as they are, and
\`beetle-design design put assets/leaf.webp FILE\` puts one in place later. Over MCP a request is at most 1 MiB (24 MiB over
HTTP): start small and add screens with \`edit_design\`.

Icons are one component, \`components/icon.html\`: mark each icon's shapes \`data-kind="back"\`, and
\`<ui-icon kind="back">\` puts only those on the page (any component may do this; hide nothing by CSS).

A project can hold a design and screenshots of its implementation. They pair by id only, and nobody can pair or correct
one by hand: name each screenshot's case \`<screen>.<state>\` and use the design's skin and viewport ids. State
\`menu-open\` of screen \`inbox\`, in skin \`dark\` and viewport \`phone\`, is case \`inbox.menu-open\` with skin \`dark\` and
viewport \`phone\` in \`manifest.json\`. A case named otherwise shows as not in the design: fix its name and upload
again. Upload them with \`beetle-design push FOLDER_OR_ZIP --project PROJECT --design v3\`, where v3 is the named version
they were built from. Comments and decisions stay with their side.
`;
