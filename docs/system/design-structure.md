# How a design is laid out

A design is a folder of small files. HTML holds structure, CSS holds looks, JSON holds words and
data, and pictures are files. A state is a short record that says which of them to show. Every rule
of the format, and what saving refuses, is in [designs](designs.md#screens-as-folders). The
sample every installation comes with, `backend/sample-design/`, is laid out this way.

```
my-design/
├── design.json                    name, entry screen, sizes, themes, order of the screens
├── tokens.json                    colour, type, space, motion
├── flows.json                     journeys for Play
├── content.schema.json            kinds of content, and defaults
│
├── locales/
│   └── en/
│       ├── common.json            words used by more than one screen
│       └── design-review.json     words of one screen
│
├── styles/                        only what is truly global
│   ├── reset.css
│   ├── base.css                   body, headings, focus
│   └── motion.css                 named motions, written once
│
├── components/                    common controls, a file each: its HTML and its own CSS
│   ├── button.html
│   ├── menu.html
│   └── text-field.html
│
├── patterns/                      the product's own pieces that several screens use
│   └── comment-card.html
│
├── layouts/                       page frames with named places
│   ├── workbench.html             top bar, left, board, right, bottom bar
│   ├── page.html                  top bar, content
│   └── signed-out.html            one centred card
│
├── screens/
│   ├── home/
│   ├── design-review/
│   │   ├── index.html             picks a layout and fills its places
│   │   ├── states.json            one line per state
│   │   ├── views/                 one file per thing you can look at
│   │   │   ├── board.html
│   │   │   ├── comments.html
│   │   │   └── findings.html
│   │   ├── dialogs/               dialogs and menus only this screen has
│   │   │   └── handoff.html
│   │   ├── components/            components only this screen places
│   │   └── data/
│   │       ├── default.json       sample data
│   │       └── no-findings.json   only what differs from default
│   └── …                          every other screen, the same way
│
└── assets/                        artwork and sample pictures
```

A component may also sit one folder down (`components/<group>/<name>.html`); it is used by its name either way.
The agents' skill writes new ones without a group. `components/` is for what is reused; what only one screen places is written in that screen's
markup, or kept in `screens/<id>/components/`.

## A state

```json
{ "id": "findings-none", "show": { "right": "views/findings" }, "data": ["no-findings"] }
```

- Only words or numbers differ: give it `data`.
- Another part is on screen: name the part in `show`.
- A dialog or menu is open: name its file in `show`.
- A menu or message a component draws is opened: give its address, `"open": "m1/menu"`.
- Never add hidden HTML for a state.

## Samples

Draw from the foundation up: tokens, then components, then patterns, layouts and screens. A component says in its own
file how its page shows it, so no screen is ever made only to show components; a design may have
[none](designs.md#a-design-without-screens).

```html
<template>…the component…</template>
<template data-sample>
  <ui-button><span slot="label">Save</span></ui-button>
</template>
<script type="application/json" data-sample>{ "field": { "label": "Name", "value": "" } }</script>
<style>…</style>
```

Both sample blocks are optional. [What they may hold](designs.md#samples).

## What the format needs

Saving refuses what breaks these.

- **Words** are in `locales/` or the data, not in the HTML.
- **No `style` attribute.** A sample size or place is a number in the data, given with `data-vars`.
- **Pictures** are files in `assets/`, not `data:` addresses.
- **States** are records in `states.json`, not `data-when="state:…"` or `data-mark-*` in the HTML.

## Suggestions

Advice, not rules. Nothing here is refused, and Checks does not warn of it.

- Use the element that means it: `header`, `nav`, `main`, `aside`, `dialog`, `ul`, `button`.
- Give each wrapper a job: layout, meaning, scrolling, clipping or an anchor.
- Build only what the state shows.
- Keep a component's CSS in its file, and restyle it through its own variants rather than from a screen.
- Prefer a class on the part that changes to `body:has(…)`, and a lighter rule to a class written twice.
- Keep a file to one job. One that passes about 200 lines often holds two.

Checks does warn, for every design, of a few things that web standards and common tools advise
against, each with its source: see [Structure](web.md#checks).
