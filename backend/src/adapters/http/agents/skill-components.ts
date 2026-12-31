/* What the skill says of components, their samples, tokens and motions. */
import { rowsGuide } from './skill-rows.js';

export const componentsGuide = `## Components

A design is built in four layers, each made of the one before:

| Folder | Holds |
| --- | --- |
| \`components/\` | Common controls, the kind every design system has. Nothing about this product |
| \`patterns/\` | The product’s own pieces that several screens use, made from components (a comment card, a project row) |
| \`layouts/\` | Page frames with named places |
| \`screens/\` | Pages of the product: a layout, patterns and components placed, and its states |

Use the common name for a component, so anyone knows it: \`button\`, \`icon-button\`, \`button-group\`, \`menu\`,
\`menu-button\`, \`text-field\`, \`text-area\`, \`select\`, \`checkbox\`, \`checkbox-group\`, \`radio-group\`, \`switch\`,
\`slider\`, \`segmented-control\`, \`tabs\`, \`chips\`, \`badge\`, \`avatar\`, \`icon\`, \`dialog\`, \`toast\`, \`progress\`,
\`empty-state\`, \`divider\`, \`data-list\`, \`tree\`, \`toolbar\`, \`file-upload\`. Do not make \`save-button\` or
\`finding-filters\`: that is \`button\` and \`chips\` with other words. A part that only sits inside its group is named
after it: \`segmented-control-item\`. One name for one thing, not \`swatch\` beside \`swatches\`.

How a component differs from use to use is said with the same three words everywhere:

- \`variant\`, how it is drawn: \`solid\`, \`outline\`, \`soft\`, \`ghost\`.
- \`tone\`, what it means: \`danger\`, \`warning\`, \`success\`, \`info\`.
- \`size\`: \`xs\`, \`sm\`, \`md\`, \`lg\`, \`xl\`.

States are not looks. Hover, focus, pressed, selected, open and disabled are what a control is doing: style them with
\`:hover\`, \`:focus-visible\`, \`[aria-pressed]\`, \`[data-open]\`, \`:disabled\`. Never make a variant, a component or a
second drawing for one.

A picture or sample drawing is no component: write \`<template data-piece>\` and it is not listed as one.
The logo is one component, \`<template data-piece="brand">\`, with a drawing for each kind it names in
\`data-kind\`: \`symbol\`, \`horizontal\`, \`stacked\`, \`wordmark\`, \`app-icon\`, \`horizontal-one-colour\` (any
\`…one-colour\`). The Stylesheet's Brand page lays them out as a brand guide does, with the \`color.brand-*\` tokens.
On the template, \`data-clear-space="24"\` and \`data-min-size="20"\` (px) give the designer's rules; write them only
when the person gave them. A panel of the page says \`data-ground="light"\`, \`dark\`, \`brand\` or \`one-colour\`, so
the logo's own style can turn it over: \`[data-ground="brand"] .logo\`.
Structure belongs to a component, data does not: a row or card has named places such as \`icon\`, \`title\`,
\`description\` and \`action\`, rows come from the content with \`data-each\`, and a screen holds layout, uses and data.
Checks warns of a component nothing uses and of a component’s markup copied into a screen. Small ones (buttons, chips,
icons) share a page: \`<template data-sheet="Controls">\`.

\`\`\`html
<ui-menu data="menus.screens" side="right"></ui-menu>
\`\`\`

\`\`\`html
<template>
  <div class="menu"><h2 data-text="title"></h2><ul data-each="items"><li data-text="label"></li></ul><slot name="foot"></slot></div>
</template>
<style>
  .menu { padding: var(--space-2); background: var(--color-surface); }
</style>
\`\`\`

- \`data="a.b"\` on a use: inside the component \`data-text\`, \`data-v\`, \`data-each\`, \`data-when\` and \`data-bind-*\`
  read from that object of the content, never from outside it, and so do the components it places (their \`data\` is a
  path inside it). Without \`data\` they read the content’s own keys. Declare the object in \`content.schema.json\`.
- \`<style>\` beside the template styles that component's elements only, not those of components it places or of slot
  content. Tokens only, as in \`styles/\`; \`@media\`, \`@supports\` and \`@container\` work, other at-rules go in \`styles/\`.
  It comes after \`styles/\`, so at equal weight it wins.
- \`<slot name="body">\` in a component is a place. Fill it with an element that says \`slot="body"\`, directly inside
  the use: \`<ui-dialog><div slot="body">…</div></ui-dialog>\`. Several may say one slot; they stand in their order.
  What fills it reads and is styled as where it is written. Unfilled, the slot shows its own content.
- Other attributes of a use, \`variant\`, \`tone\` and \`size\` among them, arrive on the component’s element as
  \`data-prop-…\`: style \`.button[data-prop-size='lg']\`.
${rowsGuide}- Inside a component, write \`id\` and \`aria-labelledby\`, \`aria-describedby\`, \`aria-controls\`, \`for\` as usual: each
  further use gets ids of its own. Style by class, not by \`#id\`.
- \`data-mark-busy="state:loading failed"\` sets \`data-busy="true"\` in those states only; style \`[data-busy]\`.
- On a screen, a part's element is addressed by its use's \`data-id\` and its own: \`m1/title\` (nested: \`panel/menu/row\`), in
  \`screens/<id>.html\`. Comments, states' \`open\`, Inspect and \`read_element\` take that address; a use without a
  \`data-id\` gets one on saving. Markup in the screen, and in a slot, keeps its own id.
  \`<style>\` and \`<slot>\` get none: change them with \`replace\`, or by an element beside them.
- Edits change files, not addresses: to change a part for every screen that uses it, edit \`components/menu.html\` by id;
  for one use only, edit the use or the content it reads. An edit aimed at an address is refused and says which.
- \`data-when="state:loading failed"\` shows an element only in those states: in a shared component. In a screen’s
  files the state’s \`show\` says it.

### Samples

Give every component and pattern a sample in its own file, beside its template and style. Components then shows it with
each of its options, with or without a screen, and Checks reads that page:

\`\`\`html
<template>
  <button class="button"><slot name="icon"></slot><slot name="label"></slot></button>
</template>
<template data-sample>
  <ui-button><span slot="label" data-text="save"></span></ui-button>
  <ui-button size="icon" aria="Close"><ui-icon kind="close" slot="icon"></ui-icon></ui-button>
</template>
<script type="application/json" data-sample>{ "save": "Save" }</script>
\`\`\`

- Both blocks are optional. The first use is the plain one. Each option the styles select (\`[data-prop-size='sm']\`),
  show by presence or set as a state (\`data-attr-disabled="prop:disabled"\`), and each \`data-kind\`, is drawn after it,
  one at a time. A further use stands for the options it names, for one that needs other content.
- The JSON object is all the content the sample reads. Words may be written in the sample: it is on no screen.
- At the top only uses of this component, at most one block of each, 32 KiB together. Its script never runs.

## Tokens

Three layers, each pointing at the one before by name in braces:

1. **Values**, how much: \`"space.4": "16px"\`, \`"radius.pill": "999px"\`, the colours of each skin.
2. **Roles**, what for: \`"radius.control": "{radius.pill}"\`, \`"space.inset.control": "{space.4}"\`,
   \`"color.accent"\`, \`"shadow.overlay"\`, \`"motion.feedback"\`.
3. **A component’s own**, which part of it, where it may differ from the role: \`"button.corner": "{radius.control}"\`.

Styles use roles (and a component’s own tokens), not values: \`var(--radius-control)\`, never \`999px\` and not
\`var(--radius-pill)\`. Then a new look is a change to \`tokens.json\` alone. A token is written \`var(--name)\` with
dashes for dots. A name that some skin lacks a value for, and a circle, are refused.

## Motions

Write a motion once, in \`styles/motion.css\`, and use it by name in \`styles/\` or a component's \`<style>\`. Never put
\`@keyframes\` in a component's \`<style>\`. Speeds and easings are tokens, for transitions too.

\`\`\`css
/* styles/motion.css */
@keyframes menu-in { from { opacity: 0; } }
/* components/menu.html, in <style> */
.menu[data-open] { animation: menu-in var(--motion-fast) var(--motion-ease); }
\`\`\`

Declare \`motion.fast\` and \`motion.ease\` (or your own names) in \`tokens.json\` under \`all\`. End where the part rests
(give \`from\`, not \`to\`): thumbnails, checks and readers who ask for reduced motion see only the end. \`read_outline\`
lists the motions by name.
`;
