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
├── components/                    each file: its HTML and its own CSS
│   ├── controls/                  button, field, switch, tab, chip
│   ├── display/                   card, row, table, badge, avatar, icon
│   ├── overlays/                  menu, dialog, tooltip
│   ├── feedback/                  message, empty, loading, progress
│   └── review/                    comment-card, finding, approval, pin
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
│   │   └── data/
│   │       ├── default.json       sample data
│   │       └── no-findings.json   only what differs from default
│   └── …                          every other screen, the same way
│
└── assets/                        artwork and sample pictures
```

The folders inside `components/` are for people. A component is used by its name, whichever folder
it is in.

## A state

```json
{ "id": "findings-none", "show": { "right": "views/findings" }, "data": ["no-findings"] }
```

- Only words or numbers differ: give it `data`.
- Another part is on screen: name the part in `show`.
- A dialog or menu is open: name its file in `show`.
- A menu or message a component draws is opened: give its address, `"open": "m1/menu"`.
- Never add hidden HTML for a state.

## Rules

1. **HTML is structure.** No text, sample data, pasted pictures or inline styles.
2. **Use the element that means it:** `header`, `nav`, `main`, `aside`, `dialog`, `ul`, `button`.
3. **A wrapper needs a job:** layout, meaning, scrolling, clipping or an anchor.
4. **Build only what is shown.** A page should stay under 1,400 elements, where Lighthouse reports an
   excessive page.
5. **A component's CSS stays in its file.** No screen restyles it. No `!important`, no class repeated
   to win over another rule, no `body:has(…)` to tell states apart.
6. **Pictures** are files in `assets/`, with a width and a height.
7. **Motion** moves `transform` and `opacity`, not positions or sizes.
8. **One file, one job.** Split a file that passes about 200 lines.
