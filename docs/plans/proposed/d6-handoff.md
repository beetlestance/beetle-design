# D6: hand off an approved version

Status: proposed (24 Dec 2026), phase D6 ([roadmap](../roadmap.md)). Nothing is built until this plan,
and then its prototype, are approved.

## Outcome

Whoever builds the product, a person or an agent, gets one .zip from one named version: the
approved screens, live in a page that opens without Beetle Design, and the tokens, content schema,
states and fixtures behind them. What they build comes back as screenshots that pair with the design
without corrections.

It is a specification, not production code (decision 001).

## What is approved

People approve a screen at a version, not a whole version, so a handoff takes one named version and
says for each screen:

| Screen | When | In the handoff |
| --- | --- | --- |
| Approved | Approved at this version, or at an earlier one and nothing it draws from has changed since | Yes |
| Changed since approved | Approved at an earlier version; the dialog names what changed ("tokens.json: color.accent") | Only when asked, marked |
| Not approved | Changes requested, or no decision | Only when asked, marked |

- What a screen draws from: its file, the components it places, its states, the styles, tokens, skins
  and viewports, and the schema and fixture values of the fields it shows. A change to another screen
  does not count.
- Screens approved at different versions are never mixed: they would not share one set of tokens.
- A checkpoint cannot be handed off, as it cannot be approved. With no approved screen, nothing is
  exported unless the others are asked for.

## What is in it

`<project>-<version>-handoff.zip`:

| Path | Holds |
| --- | --- |
| `README.md` | What this is, the screens and their approval, how to open, build and send back; written for people and agents |
| `handoff.json` | The same as data: project, version id and name, screens with status, fields and components, every combination, known limits, open comments |
| `preview.html` | Every screen, state, skin, viewport and profile, live, in one file |
| `tokens.css` | The tokens as custom properties, per skin, ready to use |
| `design/` | The version's own files for these screens: tokens, states, content schema, fixtures, styles, components and markup |

- **Known limits** come from what people [sorted](../../system/web.md#sorting-what-breaks): a value
  marked can't happen, with the schema limit that would say so; one marked expected; a bug still open.
- **Open comments** on these screens are listed with their text and a link. No names or emails are in
  the file.
- Made when asked for, never stored: no migration. The same version, decisions, comments and sorted
  breaks give the same bytes.

## No images

There are no screenshots in the .zip. A design is live HTML everywhere (D3), and the installation
runs no browser. `preview.html` does the job better: it can be resized, inspected and run.

Whoever needs pictures takes them with their own browser. `handoff.json` lists every combination with
its address, such as `preview.html#screen=inbox&state=menu-open&skin=dark&vp=phone&profile=ideal&bare=1`;
`bare` draws the page alone. Browsers and systems render differently, fonts most of all, so the README says
to take the design's and the implementation's pictures with the same browser on the same system.

## The way back

Each combination also has the ids to use in the upload: case `inbox.menu-open`, skin `dark`,
viewport `phone`. Uploaded under them (`?project=`), the implementation pairs by id and **Compare with
design** works at once. `read_changes` and Compare already say what differs between the version
someone built from and a newer one.

## Where it is

- **Viewer**: **Hand off** under a named version in the version menu (in "⋯" on a phone) opens a dialog:
  the screens with their status, what is included, open comments and bugs as warnings, **Download**, and
  **Copy for an agent**: a short instruction with the address, never a token.
- **API**: `GET /api/v1/projects/{p}/design/versions/{v}/handoff` answers `handoff.json`; `…/handoff.zip`
  the file; `?screens=all` includes what is not approved. Any role on the project, or a token with **read**:
  the files are readable to them already.
- **MCP**: `read_handoff` answers `handoff.json`, or one file of it by path. The .zip is HTTP only, as
  uploads are.

## Safety

- `preview.html` carries the viewer's own frame runtime (about 11 KB), and draws the design in a
  sandboxed frame. Its policy admits only that script and no request, as in the viewer; scripts in a design are
  removed.
- Design text placed in the page is escaped, so it cannot end the script it is in.
- A version is at most 4 MiB, which bounds the .zip and the preview.
- Decision 008 says versions are never exported. It would then say: the history is never exported; a
  handoff is one named version's files.

## Prototype first

1. The dialog: everything approved; some screens changed since; nothing approved; 390 px.
2. `preview.html`: its controls, a state open, both skins, 390 px.
3. `README.md` as written for the sample design.

## Delivery

1. The prototype, approved (no release).
2. The .zip, `preview.html`, the API and the dialog. 0.26.0.
3. `read_handoff`, the agent skill and a guide. Proven by building one sample screen from the .zip
   alone and uploading its screenshots: every one must pair without a correction. 0.27.0.

## Left out

- Framework code, and components for React or others (decision 001).
- Sending the handoff to a repository or issue (decision 021).
- Other token formats, such as the Design Tokens Community Group's, until someone needs one: tokens here have no types,
  so each value's would have to be guessed.
- Approving a whole version at once ([combined decisions](../roadmap.md#after-the-core-phases)).

## Questions

1. May screens that are not approved be included when asked for? Proposed: yes, marked in the dialog,
   `README.md` and `handoff.json`.
2. May a Viewer download it? Proposed: yes; they can already read every file in it.
3. Should open comments be in the file? Proposed: yes, their text without names.
