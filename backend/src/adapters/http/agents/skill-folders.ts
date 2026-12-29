/* The skill's part on making a design: its folders, a state as a record, a small whole example and
   how a flat design moves over (docs/system/design-structure.md). */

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
    text: `{ "all": { "space.4": "16px" }, "skins": { "light": { "color.bg": "#ffffff", "color.ink": "#1c1c1c" } } }
`,
  },
  {
    path: 'content.schema.json',
    text: `{ "type": "object", "properties": {
  "title": { "type": "string" }, "none": { "type": "string" },
  "clear": { "type": "object", "properties": { "label": { "type": "string" } } },
  "messages": { "type": "array", "maxItems": 50, "items": { "type": "object", "properties": {
    "subject": { "type": "string", "maxLength": 200 } } } } } }
`,
  },
  {
    path: 'locales/en/inbox.json',
    text: `{ "title": "Inbox", "clear": { "label": "Clear all" }, "none": "No messages." }
`,
  },
  {
    path: 'styles/base.css',
    text: `body { margin: 0; background: var(--color-bg); color: var(--color-ink); }
`,
  },
  {
    path: 'layouts/page.html',
    text: `<template><main class="page"><bd-slot name="content"></bd-slot></main></template>
<style>.page { padding: var(--space-4); }</style>
`,
  },
  {
    path: 'components/controls/button.html',
    text: `<template><button type="button" class="button" data-k="label"></button></template>
<style>.button { min-height: 44px; padding: 0 var(--space-4); }</style>
`,
  },
  {
    path: 'screens/inbox/index.html',
    text: `<bd-use layout="page" data-id="page">
  <bd-slot name="content">
    <h1 data-id="title" data-k="title"></h1>
    <bd-part name="body"></bd-part>
  </bd-slot>
</bd-use>
`,
  },
  {
    path: 'screens/inbox/views/list.html',
    text: `<ul data-id="list" data-each="messages"><li data-k="subject"></li></ul>
<bd-use name="button" data-id="clear" data="clear"></bd-use>
`,
  },
  {
    path: 'screens/inbox/views/empty.html',
    text: `<p data-id="empty" data-k="none"></p>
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
];

const example = exampleFiles.map(({ path, text }) => `=== ${path}\n${text}`).join('');

export const foldersGuide = `## Creating a design

Make every new design in this layout from the first file. HTML holds structure, CSS looks, JSON words and data, and
pictures are files. \`create_design\` takes the files as \`[{ "path", "text" }]\` and makes version v1.

- \`design.json\`: name, entry screen, skins, viewports and content profiles. \`tokens.json\`: values per skin and for
  all skins; \`color.bg\` is \`var(--color-bg)\` in styles. \`flows.json\`: [Prototype](#prototype).
- \`content.schema.json\`: every field, its kind and its real limits. \`locales/en/common.json\` holds words several
  screens use and \`locales/en/<screen>.json\` one screen's, bound with \`data-k\`.
- \`styles/<name>.css\`: only what is truly global (reset, body, headings, focus, motions), tokens only.
- \`layouts/<name>.html\`: a page frame written like a component, with a \`<bd-slot>\` for each place; a screen picks one
  with \`<bd-use layout="page">\`.
- \`components/<name>.html\`: the common controls ([Components](#components)); one folder down is read too.
- \`patterns/<name>.html\`: the product's own pieces used by several screens, made from components. A pattern may use
  components and patterns; a component may not use a pattern. Names are unique across components, patterns, layouts
  and screens' own components.
- \`assets/<name>.svg\`, \`.webp\` or \`.png\` (the last two as base64 in \`text\`), shown with
  \`<img src="assets/leaf.svg" width="40" height="40" alt="">\`. Never a \`data:\` address.
- \`screens/<id>/\`: \`index.html\`, what every state has, with \`<bd-part name="body"></bd-part>\` where a part goes;
  \`views/\` and \`dialogs/\`, one file per part; \`data/default.json\`, the sample data; and \`states.json\`.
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
  \`data-mark-*\` are refused in a screen's folder (a list's \`data-when="empty:messages"\` stays). In Play go to a dialog
  another state shows with \`data-go="inbox.menu"\`.
- \`profiles\`, \`group\` (the heading the screen is listed under), \`show\` and \`data\` beside \`states\` hold for all of them.

### What a screen's folder needs

Saving refuses a screen in a folder that breaks one of these:

- No text or sample data in the HTML: words come from \`locales/\` or the data.
- No \`style\` attribute. A sample size is a number from the content: \`data-vars="card.size"\` sets
  \`{ "width": 320 }\` as \`--width\`, for \`calc(var(--width) * 1px)\`.
- No \`data:\` picture, and no \`data-when="state:…"\` or \`data-mark-*\`.
- A \`data-id\` is unique in the screen's folder. Edits, comments and \`read_element\` may name \`screens/inbox.html\` and
  \`components/button.html\`: the file that holds the element is found. \`writeFile\`, \`replace\` and \`deleteFile\` take the
  real path.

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

### An older, flat design

One with \`screens/<id>.html\`, a \`states.json\` for all screens and \`fixtures/<profile>.json\` works as before: edit it as it
is, and give a new state there \`data-when\` and \`data-mark-*\`. A design may hold both kinds. Move a screen only when
asked, one at a time, in one \`edit_design\` with all of it:

1. Write \`screens/<id>/index.html\`, \`views/\`, \`dialogs/\`, \`data/\` and \`states.json\`, by hand and not by cutting the old
   file up. Keep the screen's id, every state's id and every \`data-id\`, so comments and approvals stay.
2. \`deleteFile\` \`screens/<id>.html\`, and \`setJson\` its entry in \`states.json\` without a \`value\`, which removes it (delete that file with the last one).
3. Move the screen's words to \`locales/en/<id>.json\` and its data to \`data/\`, and out of \`fixtures/\`.
4. \`read_changes\`: a state that looks the same is not listed. Look at those that are.

Read the installation's sample, project \`_design\`, for a bigger example, when it is there and has \`layouts/\`
(\`GET /api/v1/projects/_design/design/versions/head/files\`). A refusal names each file and line in
\`problems\`. With the files in a folder, \`beetle-design design create FOLDER --project PROJECT\` sends them as they are, and
\`beetle-design design put assets/leaf.webp FILE\` puts one in place later. Over MCP a request is at most 1 MiB (6 MiB over
HTTP): start small and add screens with \`edit_design\`.

Icons are one component, \`components/display/icon.html\`: mark each icon's shapes \`data-kind="back"\`, and
\`<bd-use name="icon" kind="back">\` puts only those on the page (any component may do this; hide nothing by CSS).

A project can hold a design and screenshots of its implementation. They pair by id only, and nobody can pair or correct
one by hand: name each screenshot's case \`<screen>.<state>\` and use the design's skin and viewport ids. State
\`menu-open\` of screen \`inbox\`, in skin \`dark\` and viewport \`phone\`, is case \`inbox.menu-open\` with skin \`dark\` and
viewport \`phone\` in \`manifest.json\`. A case named otherwise shows as not in the design: fix its name and upload
again. Upload them with \`beetle-design push FOLDER_OR_ZIP --project PROJECT --design v3\`, where v3 is the named version
they were built from. Comments and decisions stay with their side.
`;
