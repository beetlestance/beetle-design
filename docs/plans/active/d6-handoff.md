# D6: hand off an approved version

Status: approved, prototype too (24 Dec 2026), phase D6 ([roadmap](../roadmap.md)). Steps 1 to 3 shipped in 0.26.0
and 0.27.0; what they do is in [designs](../../system/designs.md#handoff). Next is step 4, the preview.

## Outcome

Whoever builds the product, a person or an agent, gets one named version: its approved screens, and
the tokens, content schema, states and fixtures behind them, as one .zip or file by file over MCP.
What they build comes back as screenshots that name that version and pair with it by id.

It is a specification, not production code (decision 001).

## What is approved

People approve a screen at a version, not a whole version, so a handoff takes one named version and
says for each screen:

| Screen | When | In the handoff |
| --- | --- | --- |
| Approved | Approved at this version, or at an earlier one and nothing below has changed since | Yes |
| Changed since approved | Approved at an earlier version; what changed is named ("tokens.json") | Only when asked, marked |
| Approved later | Approved at a later version, which replaced any earlier approval; that version is named | Only when asked, marked |
| Not approved | Changes requested, or no decision | Only when asked, marked |

- Changed means: the screen's file, a component it places (also through another), its entry in
  `states.json`, or any change at all to `design.json`, the styles, tokens, content schema or fixtures. Which
  screens a token or class reaches is not worked out: a wrong "unchanged" would hand off a look nobody
  approved. The cost is accepted: one token change asks for every earlier approval again.
- Review shows the same status beside the decision, so nobody first learns of it in the dialog.
- Screens approved at different versions are never mixed: they would not share one set of tokens.
- A checkpoint cannot be handed off, as it cannot be approved. With no approved screen, nothing is
  exported unless the others are asked for; then the first line of the README says so.

## What is in it

`<project>-<version>-handoff.zip`:

| Path | Holds |
| --- | --- |
| `README.md` | What this is, the screens and their approval, how to read the markup, build and send back; for people and agents |
| `handoff.json` | The same as data: project, version id and name, screens with status, each state's upload id, one address pattern for every combination, known limits, comments |
| `tokens.css` | The tokens as custom properties, per skin, written by the code the frame uses |
| `design/` | The version's own files for these screens: tokens, states, content schema, fixtures, styles, components and markup |
| `preview.html` | From step 4: every screen, state, skin, viewport and profile, live, in one file |

- **Known limits** come from what people [sorted](../../system/web.md#sorting-what-breaks). **Can't happen** is said
  plainly, with the schema limit: it is about the product. **Bug** and **Expected** are about a drawing, so they name
  the browser and system they were seen in.
- **Comments** on these screens that are open, reopened, or fixed and not yet resolved: the text, the element
  (file and id), state, look and a link. No names or emails are in the file.
- **A state that does not load** is named, with the reason, in the dialog, `README.md`, `handoff.json` and the preview.
- The .zip is made when asked for, never stored. The same version, decisions, comments and sorted breaks give
  the same bytes.

## No images

There are no screenshots in the .zip, which the D3 plan had left to this phase. A design is live HTML
everywhere, and the installation runs no browser. People follow the links into the viewer. An agent's token opens
no viewer, so an agent cannot see the design until `preview.html`; whoever then needs pictures takes them
with their own browser, one address for each combination.

Browsers and systems render differently, fonts most of all: the README says to take the design's and the
implementation's pictures with the same browser on the same system.

## The way back

- Each combination has the ids to upload under: case `inbox.menu-open`, skin `dark`, viewport `phone`.
- An upload names the version it was built from (`?project=…&design=v3`), kept with the revision. **Compare with
  design** and pairing then use that version, and say when a newer one is approved. Without it they
  work as today: the version approved for the screen, else the newest named one.
- `read_changes` and Compare say what differs between the version built from and a newer one.

## Where it is

- **Viewer**: **Hand off** under a named version in the version menu (in "⋯" on a phone) opens a dialog: the
  screens with their status, open comments and bugs as warnings, the address for an agent, and **Download**.
- **API**: `GET /api/v1/projects/{p}/design/versions/{v}/handoff` answers `handoff.json`; `…/handoff.zip`
  the file; `?screens=all` includes what is not approved. Any role on the project, or a token with **read**.
- **MCP**: `read_handoff` answers `handoff.json`, or one file of it by path: the first way for an agent to read a
  whole stylesheet. The .zip is HTTP only, as uploads are.

## The preview

`preview.html` is for whoever has no way into the viewer: an agent, or someone outside.

- The frame's page cannot be used as it is: it exchanges messages with one exact origin, and a page opened from
  disk has none (tried in Chrome: refused). The preview gets its own entry that calls the frame's `render`
  directly, in a sandboxed frame, with its own controls, addresses
  (`#screen=inbox&state=menu-open&skin=dark&vp=phone&profile=ideal`) and `bare=1` for the page alone.
- Its policy is in the file (`<meta>`): only its own scripts, by hash, and no request. Scripts in a design are
  removed, and design text is escaped so it cannot end the script it is in.
- The web build makes it; the backend image must then carry it, which it does not today.

## Prototype first

Approved on 24 Dec 2026.

1. The dialog: everything approved; some screens changed since; nothing approved; 390 px. Review's status line.
2. `README.md` as written for the sample design.
3. `preview.html`: its controls, a state open, both skins, 390 px; opened from disk in Chrome, Firefox and Safari.
   If one of them refuses, the approach changes before anything depends on it.

## Delivery

1. The browser and system named beside results, and kept with comments and sorted breaks. **0.26.0.**
2. The prototype, approved (no release).
3. `handoff.json`, the .zip, `read_handoff`, the dialog, the status in Review, and uploads that name their version.
   Decision 008 then says: the history is never exported; a handoff is one named version's files. **0.27.0.**
4. `preview.html`, the agent skill and a guide. Proven by building one sample screen from the .zip alone and
   uploading its screenshots: each must pair without a correction. 0.28.0.

## Settled

- Screens that are not approved are included when asked for, marked in the dialog, `README.md` and `handoff.json`.
- A Viewer may download it: they can already read every file in it.
- Comments are in the file, without names.

## Left out

- Framework code, and components for React or others (decision 001).
- Sending the handoff to a repository or issue (decision 021).
- Other token formats, such as the Design Tokens Community Group's, until someone needs one: tokens here have no
  types, so each value's would have to be guessed.
- Approving a whole version at once ([combined decisions](../roadmap.md#after-the-core-phases)).
