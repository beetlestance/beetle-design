Beetle Design follows [semantic versioning](https://semver.org/). Each release on GitHub
carries its section of this file. A release starts when `package.json` on `main` names a
plain `X.Y.Z` version that has no `vX.Y.Z` release and this file has a `## X.Y.Z` section
([release pipeline](docs/system/release.md)).

## 0.114.3

A screen and a design can be larger. No database change; nothing is drawn or checked again.

- A screen holds at most 1,000 states, was 400, and names at most 1,000 presses.
- A design holds at most 10,000 files, 1 MiB each and 16 MiB together. Before: 4,000 files, 512 KiB and 8 MiB.
- Creating a design or saving many changes in one request takes up to 24 MiB, was 12 MiB. Over MCP it stays 1 MiB.

## 0.114.2

A screen can have twice as many states. No database change; nothing is drawn or checked again.

- A screen holds at most 400 states, was 200, and names at most 400 presses.

## 0.114.1

A design can be twice as large. No database change; nothing is drawn or checked again.

- A design holds at most 4,000 files, 512 KiB each and 8 MiB together. Before: 2,000 files, 256 KiB and 4 MiB, which a
  product of about 20 screens and 1,500 states reached.
- Creating a design or saving many changes in one request takes up to 12 MiB, was 6 MiB. Over MCP it stays 1 MiB.

## 0.114.0

Hidden changes have a filter of their own. No database change; nothing is drawn or checked again.

- **Changed** lists and counts only what looks different. A state that looks the same although something in it changed is now
  under **Hidden changes**, in the same menu, with its own count. The choice is there only when there are some.
  Such a state still says "changed, hidden" under All and keeps its approval.
- Where every change is hidden, Changed says "No visible changes." instead of "Nothing changed."

## 0.113.0

The Changed list appears at once, and says where a change is hidden. No database change; pictures are drawn again once.

- **Changed** lists a state as soon as what it is made of differs, as "may have changed", before anything is drawn.
  Drawing then settles each: it says "changed", or leaves the list. Before, nothing was listed until it was drawn.
  In a design of 762 states where 756 may have changed, all were listed 1.1 s after the comparison started on a
  development machine.
- A state that looks the same although something in it changed now says "changed, hidden": the change is covered by a
  dialog, scrolled out of view, cut off or shown only on hover. It keeps its approval. A change to a part that many
  screens share can list many such states.
- Telling a hidden change from none takes another reading of the states that look the same, so settling a large change
  takes longer in the background.

## 0.112.2

Sign-out really signs out, and the renderer no longer runs out of memory after a large save. No database change; nothing is
drawn or checked again.

- **Sign out** and **Sign out everywhere** now also end the sign-in provider's session in this browser, when the provider has a sign-out page.
  Before, the next sign-in used the same account at once, with no way to choose another. The next sign-in
  asks which account to use, and **Use another account** works the same way. **Before you update**, register your Beetle Design address followed by `/` as an
  allowed address to return to after sign-out: in Keycloak, **Valid post logout redirect URIs** of the client. Other products
  that share the provider's session ask for sign-in again too.
- The renderer's Node process was limited to 192 MB whatever the container had. Two versions of a large design
  filled that, and it stopped and started again in the middle of the work. It may now use 19 % of the container's memory.

## 0.112.1

Checks finish sooner after a small change. No database change; nothing is drawn or checked again.

- Checks asked for its earlier results a few at a time, about 150 questions for a design of 800 states, and its pages
  waited for the answers. It now asks for many at once, and checks while it asks. After a change to 20 states the last
  result came in 3.0 s instead of 4.7 s on a development machine; after one to about 110 states, in 13.1 s instead of 14.8 s.
- What Checks reads of a screen for Break UI is read on one page, not on each, so the whole design is sent once.
- What a state is made of is worked out once for its results and its pictures, and known pictures are found again after
  the checks, not before them.

## 0.112.0

Break UI is faster and lists problems as it finds them, and the screen you have open is compared and checked first. No
database change; every design is compared and checked again once.

- After a large change, the screens someone has open go before the rest in the comparison, in Checks and in Matrix's
  pictures, also when they are opened while the work goes on. The whole takes as long as before.
- Withdrawing the approval of a component, page or flow puts back the approvals its states had before. They were deleted,
  so states approved long ago came back as not decided. Only approvals made from this release on can be put back.
- Break UI lists each problem as soon as it knows which field causes it, marked "still measuring" until its length,
  places, cause and fix are known. Checks also says which screen it is on and how many of its fields are done.
- Break UI and Checks read a large page once for all it finds, not once for each problem, and trying a fix first asks only
  whether the problem is gone. On a cut-down large screen a run took 69 s instead of 90 s, with the same results.
- Break UI does not draw the same page again to look at it, and sends its progress only when it changed.

## 0.111.1

Break UI finishes on screens with hundreds of states. No database change; nothing is drawn or checked again.

- Trying all of a very large screen's content long at once names thousands of values in one finding, more than the 500 a
  result could hold, so the whole run was refused at its end. A finding now holds up to 10,000, and a result 2 MiB.
- Checks no longer reads a screen's content again for one state after another.

## 0.111.0

A small change to a large design is compared and checked in seconds. No database change; every design is checked again once.

- Checks and Styles in use are kept for each state rather than for each screen. Changing one state of a screen of 136
  no longer has the other 135 looked at again.
- A comparison settles each state with one drawing where it can, instead of drawing every theme and size side by side,
  and leaves the picture to the state's check, which needs the same drawing.
- Whether a state loads is learnt when it is checked, not in a pass of its own.
- Checks looks at one state of every screen first, so a problem in a shared component shows at once.
- Drawing and reading a page takes about a fifth less work.
- A component's own page was sometimes drawn with the content of the page before it, failed, and was drawn again.

## 0.110.0

Comparisons, Checks, Styles in use and Break UI are faster, above all for large designs. No database change.

- A save draws only the states it can have changed. Before, a change to any one component, piece of content, token or
  description had every state of the design drawn again. Checks are kept in the same way, but run again when a
  token changes, as they may offer any token in place of a value.
- The worker draws on as many browser pages at once as it has processors, up to eight, instead of two. Give it more
  than the two CPUs and 1 GiB of the Compose file for large designs.
- Break UI tries its values on several pages at once.
- A component that holds many kinds, such as a set of icons, is no longer copied whole for each one drawn.
- The list of Checks needs far less memory to put together, and is kept for when it is asked again.
- A release that does not change how pages are drawn no longer has every picture made again.

## 0.109.1

The server no longer runs out of memory when a large design is saved. No database change.

- The check of a save read the content schema again for every set of content on every screen and kept each copy. For a
  design of 1,400 files that was 180 MB, so two saves at once could stop the server. It is now read once: such a check
  needs about 60 MB and takes about half the time.
- Checks of saves, comparisons of versions and the ways through a design run at most two at a time; others wait.

## 0.109.0

Beetle Design has a logo of its own. No database change.

- The logo is the letters b and d facing each other: their stems are a beetle's antennae and their bowls its wings.
  It is in the app, on the sign-in and permission pages, in the docs and in the browser tab.
- The brand colour is violet in place of amber, in the logo, the drawings of an empty page and the bar of a page that
  is still loading. The colours that say something, such as a warning's amber, are as they were.
- The README film and its pictures show the new logo and colours.

## 0.108.7

Checks reports fewer things that are not wrong. No database change.

- Text and controls inside a closed fold (`<details>`) are no longer checked: nobody sees them.
- A part on its component's own page, such as a menu item, is no longer reported for having no menu around it.
- Items placed in grid cells they share are no longer listed from results kept before 0.108.0. Designs are checked
  again once after the update.

## 0.108.6

The list of what Checks found opens on designs with very many states. No database change.

- `beetle-design design checks`, the API and MCP answered "Renderer unavailable" for a design whose list took over
  30 seconds to put together. The slow part is now read a screen at a time, and nothing is read twice.

## 0.108.5

Compare no longer lists some states that look the same. No database change.

- A state counted as changed when a drawing in it, such as a logo, named another size in its markup but was shown at
  the same size. The size it is shown at now counts. Versions are compared again once after the update.

## 0.108.4

Checks finish on designs with very many states. No database change.

- Checks of a design stopped at a screen with so many states that opening them all took over 25 seconds. They are
  now opened in several turns, and other work may have the renderer between them.
- After Checks, missing Matrix previews are drawn two at a time where the renderer has room.

## 0.108.3

Changes whose answer is lost are checked again, and comments fit a short window. No database change.

- When the answer to a change of a project, organisation, session, service account or token is lost, the page reads
  the list again and says the change could not be confirmed. Its dialogs take one press while saving.
- In a short window, or with the browser zoomed in, comments leave room for the design, and a long comment box scrolls.
- Enter and Escape that belong to a language's input method no longer send or close a comment.
- The instructions for agents start a checkout with one command, `npm run dev`.

## 0.108.2

A busy renderer is waited for, and a comment sent again is saved once. No database change.

- Checks no longer say the renderer is unavailable while it is busy, as with a very large design. A request waits
  its turn, the page goes on showing how far it is, and `design checks` asks again. It is said only when the
  renderer cannot be reached, refused the work or stopped answering.
- Sending a design comment or reply again after a lost answer adds no second one, and text changed before trying
  again is saved on that comment. The command line and MCP work as before; both may now send an `id`.

## 0.108.1

The app's own style values match its design's v8. No database change.

- `tokens.css` has the three motion values that the design gained for Play.

## 0.108.0

A Brand page, and variants on components and Stylesheet pages. No database change.

- A design's logo has its own **Brand** page, first in the Stylesheet: the main logo, its versions, on light, dark
  and the brand colour, clear space and smallest size, small sizes, the app icon and the brand colours. Mark the
  logo's component `data-piece="brand"`.
- Variants work on components and Stylesheet pages as on screens. Compare there offers **Variants**, today's
  and each variant that changes the part stand side by side with their comments, the left panel lists
  components and pages too, and an Admin can **Use** a variant from there. A comment's link opens the
  variant it is on.
- Checks no longer report items as overlapping when they are placed in grid cells they share.

## 0.107.0

Interrupted reviews, uploads and comparisons recover, and a worktree starts with one command. No database change.

- Start a local worktree with `npm run dev -- 4810`. The launcher prints both URLs and the data directory.
- Retrying a screenshot comment whose answer was lost does not add it twice. Changes to a review are saved
  one at a time, in the order pressed.
- Approve and Undo stop when a conflicting decision arrived meanwhile. Approve also stops for a newly
  opened comment. A large screenshot review can be saved again: display information is left out of the request.
- A change the installation may or may not have kept is said to be unconfirmed.
- Retrying an upload checks whether it was published before sending it again, and keeps its organisation.
  A Playwright import can read its status again without publishing again. Upload progress is read out by
  screen readers and the panel fits narrow windows.
- Failed comparison pages wait for Retry. Live updates reconnect when the browser comes online.
- Browser tabs identify each view. Dialogs keep keyboard focus, also over one another and across resizes;
  consent actions fit narrow windows and Matrix shows keyboard focus in forced colours.
- Interrupted comparisons keep their retry count across a restart. A comparison waiting to retry no longer
  holds up others, a comparison asked against `head` keeps the versions it was given, and a closed renderer
  connection ends an outstanding write.
- `design pull` checks the returned files and never writes over a file. `design create` enforces the file
  and size limits as it reads.
- `design checks` gives severity counts over the whole list when it is cut to 5,000 problems, and Checks
  says when findings were omitted before grouping.
- The Mossy design includes a trip to notification settings and back. The README has a walkthrough,
  screenshots and a deployment diagram, beside new contribution and security notes.

## 0.106.0

A press can change part of the page on view. No database change.

- In a screen's `interactions.json` a press may `add` states of the screen to what is on view and `remove` them, in
  place of a `target`: one menu, dialog or folded panel opens from every state without a state drawn for each. Play,
  flows, Checks, Inspect and the handoff's `preview.html` follow it.
- In Play, going to another state of the same screen leaves its lists and panels scrolled where they were.
- In the left panel a screen no longer repeats its group's name, and a group that is one screen of the same name has
  no heading of its own.
- The server and the `beetle-design` command say the release's own version; 0.105.2 said 0.105.1.

## 0.105.2

Lists open in Play, and a pinch zooms only the board. No database change.

- A press on a `<select>` is told when a value is picked. It was told on the click that opens the list, so the page
  moved on before anything could be picked.
- An `<option>` may have its own `data-press`, which wins over the list's: each value can lead to its own state.
  A list with neither opens and keeps what is picked.
- On desktop, a pinch over a live reading board such as Stylesheet Type zooms the board even after
  it has been still or scrolled. Edge could magnify the whole viewer and cut off both side panels. Hover effects and
  lists on such a board work in Play.

## 0.105.1

Large designs are drawn and checked again. No database change.

- A version whose components with a sample are many and whose `content.schema.json` is large is drawn, compared and
  checked on the server; every job for it failed, so its Checks, pictures and list of changes stayed empty.
- `design checks` and the list of Checks answer for a large design that was just saved; after 30 seconds the
  request was cut off with a 502.

## 0.105.0

A design starts with its foundation: tokens and components, screens later. No database change.

- A design may have no screens, and `entry` in `design.json` is optional. Review, Matrix, Checks, comparison,
  approvals, comments, the Home card and the handoff work without one.
- A component or pattern may hold a sample beside its template and style (`<template data-sample>`,
  `<script type="application/json" data-sample>`). Its page shows the plain use and each option once, and Checks reads
  that page. It is on no screen, and a change to it ends no approval.
- A component's page shows up to 200 kinds, so an icon set shows its icons; it showed 12.
- `design checks` also lists what is on the sampled components' pages, and says which are not checked. `read_outline`
  lists under `unsampled` the components without a sample.
- Comments on a component or the Stylesheet may name no screen and state.

## 0.104.0

What Checks finds, from the command line. No database change.

- `beetle-design design checks [version]` lists what the Checks page lists, from what is already checked, and
  says which states are not. It is also `GET …/design/versions/{version}/checks`, which a token may read.

## 0.103.1

Tall screens scroll, and three wrong Checks findings are gone. No database change.

- A screen taller than its window scrolls without stopping: a scroll no longer counts as the page drawn anew, which took
  the pointer from it for a moment each time.
- Checks no longer says, now and then, that a picture already written `loading="lazy"` is loaded while nobody sees it.
- "A rule that matches nothing" is no longer said of a screen's own style that styles an element of a component,
  pattern or layout on that screen.
- A font stack that starts with a dash, such as `-apple-system`, is the token's in Checks and Styles in use, no longer
  "not one of the fonts". Every state is checked anew, and a Break UI run is run again.
- A Stylesheet page draws in a design that has no `fixtures/<profile>.json`, in place of "This state does not load".
- The `create_design` tool says how the files are laid out today.

## 0.103.0

Project settings and removing a person. **Database migration to schema 26 (PostgreSQL 17): back up first.**

- A project has a settings page, from **Settings** in its card's menu on Home and from its name in the top bar.
  **General** renames it, moves it and removes it; **Checks** sets the largest text, 100, 130, 150 or 200 % (the
  default), and shows whether the design is checked right to left. An Admin of the project changes them; everyone
  else with a role reads them.
- Break UI tries the project's largest text, and at 100 % no larger text. Results of another size stay apart;
  those at 200 % are as before. No approval changes.
- The card menu's button is named "More".
- The Owner and installation Admins can **Remove** a person with no access, or a blocked one, on Installation's
  Members; blocked people have their own list at its end. Comments and decisions keep the name, and the person is
  added again with no access at their next sign-in.
- The agents' skill opens with where each file goes: the folders of a design, one part or component a file, and what
  to write for a new screen, state, component or word. Its editing examples and the MCP tools' hints name those
  files too; they named one file for a whole screen, `screens/inbox.html`, which a design no longer has.

## 0.102.0

- In Play, the right panel says when the state on view still waits, as "This state changed since v5", with
  **Approve state**. Approving a flow does not approve a state the flow does not go through, and the panel said only
  that the flow and the interaction were approved.

## 0.101.3

- The version menu closes at once when a version is chosen. It could vanish, show again and vanish.

## 0.101.2

- A version chosen in the version menu is selected at once, with the bar that says the design is opening. The
  design before it no longer stays under its old name until the new one has downloaded. The zoom, the panels
  and a comment being written are as they were once it opens.

## 0.101.1

- Changing the version of a design is quick on a slow connection. The page asks only for the files that differ
  from a version it has read; for a design kept in folders it had been downloading all of them each time. The
  version you choose is downloaded before the one it is compared with, one you were just on opens without a
  download, and the browser keeps the files between visits.
- The server no longer stops for about a second to work out a version's interactions the first time it is opened.

## 0.101.0

- Play: **Approve flow** approves every interaction and state of the running flow that still waits, after one
  question, and **Undo flow** takes that back.
- A flow is marked approved only when its interactions are approved too. Before, its states alone were enough.

## 0.100.0

- Review loads the screenshots before and after the one on view, so stepping to them is instant.
- Checks on the implementation says "Not scanned" when no scan was uploaded, where it said "No problems". It no longer
  lists every state under "No board named" when the upload has no design pictures.
- The web container's access log has the time each request took, and no longer has the query of an address.
- A variant's Play now lists that variant's interactions, as a design's does, without approving them.
- What loads while Home is still sliding to a project now moves in with the view and fades in, instead of
  appearing in place.
- On both Matrices, the cells now glide to their new size and place for −, +, Fit and their keys; a pinch still
  follows the fingers, and nothing moves with reduced motion.

## 0.99.2

- A board smaller than its stage stays in the middle while it is pinched. Since 0.99.0 it followed the pointer and
  then slid back.
- A pinch over a board that has only just opened no longer zooms the whole window.
- Zooming a component opened from a screen no longer shrinks it to 10 % at the first touch.

## 0.99.1

- Play: **Show me** is now called **Hint**.
- Pinching again over a live board without moving the pointer no longer zooms the whole window. 0.99.0 fixed only
  part of this. The board also stays under the pointer through a fast pinch.

## 0.99.0

- Pinching over a board near its edge no longer zooms the whole window. The board used to shrink away from under the
  pointer, and the browser then took the pinch for itself; now it stays under the pointer until the pointer moves.
- Play: **Show me** is a switch, so that it shows whether it is on.
- Export comments now covers a design's comments: the same icon and `e` on a design's Comments tab, variants
  included. The API, the CLI (`comments --version head`) and `read_comments_report` take `version` or `direction`.

## 0.98.2

- A screenshot no longer flickers as it loads, in Review and in Compare with design. The one before it, or its
  small picture, stays until it is ready to draw; before, the stage was empty for a moment on each side of the
  small picture.
- Play: **Show me** stays on. Pressed once, it rings what to press at each step of the flow, until it is pressed again.
- Motion: long names of states no longer make the panel scroll sideways.
- Motion: dragging the line, or Replay, no longer shows the screen before for a moment as it starts.

## 0.98.1

- In a window under 1240 px, Play's controls and the Opacity slider no longer cover the panel's Approve button: the
  panel ends above them.
- The Motion tab names every part in words; some showed an internal id.

## 0.98.0

- Play lists every screen's interactions: presses that stay on it, exits and enters. Pick one to see where its
  control is, press it, and approve it. An approval holds until where it leads or how it moves changes, and is
  asked of each interaction once. Waiting interactions do not make a screen less approved.
- A flow's steps are named by what is done, counted as steps, and approved through their interactions; a step
  nobody can make says "no way there". A running flow that cannot be walked keeps its goal and steps.
- After a press leaves a screen, the caption says the way taken and Back says where it goes.
- `design approve` and `approve_parts` take `interactions`; `design ways` lists them.
- Matrix: a new revision's small pictures are twice as wide, so large tiles are sharp on a high-density display.
  Revisions already here keep the ones they have.

## 0.97.2

- A workbench page the browser had magnified (by a pinch on another page, or while it loaded) can be pinched
  back to its size; before, every pinch out was cancelled and only a reload helped.
- Compare: zoomed out, the two pages stay in the middle of the stage instead of jumping to its top; at 1:1 and
  larger, they scroll clear of the right panel, which used to cover their right end until it was closed.
- Zooming a component sheet out no longer cuts it off at the right or lays it out anew: the drawings keep their
  rows and places at every zoom, and the names shrink with them below Fit's size.
- A screenshot taken at double density (`deviceScaleFactor` 2) keeps its real size: 1:1, the zoom percent and
  Fit go by CSS pixels, so it is sharp and no longer twice as large. Its viewport must have the CSS width.
- Flows follow the colours and the filter: a step is marked as its state is (green means approved, not walked), a
  flow is green only when every state it goes through is, and under a filter a listed step says why.
- The side panel scrolls to the row you are on: after approving, stepping or opening a link, the next row is no
  longer left out of sight.
- Checks no longer reports a control as too small to press because an open menu, list, dialog or tooltip lies over
  part of it, and a finding on one row of a list marks that row alone, not every row's copy. Checks run again once.
- Stylesheet pages, component pages and sheets no longer flicker: the drawing on view stays until the next one is
  ready at its final size, then changes in one frame. Opening or closing a panel moves them once, without stretching.

## 0.97.1

- Removing a project answers once it is gone from the list, and its files are deleted afterwards; a large project
  no longer leaves the dialog at "Removing" until it gives up. The dialog removes only the project it was opened
  for, never a later one with the same id, and closes when the project is gone though no answer came.
- The app takes its design's current tokens, and its buttons, fields, cards, dialogs, menus and chips use the
  tokens of those parts. It looks as before, except that "Ambiguous" in Compare and the Matrix is now blue, the
  design's colour for it, not violet.
- Stylesheet → Artwork shows every drawing: a file with kinds has one cell for each, a drawing that takes its
  size from its place gets the cell's, lazy pictures are fetched, and an empty drawing is said to draw nothing.
- With no flow running, the foot of the panel says how many flows the list shows ("29 flows") instead of "– / 29",
  and its arrows walk those.
- The one-line text boxes are the design's one box: the field's ground, and one dark line when focused. The Playwright
  import and an organisation's name take that ground, and in forced-colours mode every text box keeps an edge.

## 0.97.0

- **Older designs no longer open.** There is no converter and no reading of the old format. Sending one, or opening
  a version stored in it, answers one line that says so and where the new format is described. Keep a
  copy of what you need first, remove the project after updating, and create it again in the new format.
- A `data-id` may be 64 characters long, up from 32, so longer names are kept as written when a design is saved.
- A component's page no longer makes kinds of what changes nothing to see, such as `pressed="false"` or a menu
  button's `popup` where no style selects it.
- A played flow no longer says "Not drawn for" an actor on a place the flow itself leads to.
- Inspect, Styles in use and motion name a value after a token only where the style writes that token, not
  because the two values are equal.
- `read_outline` and `beetle-design design outline` answer a design small: names, ids and state ids. Give a
  `screen` for one screen's elements, presses and flows, and what each actor sees there.
- `beetle-design sync` writes the styles of patterns and of screens' own components beside the components', each as
  `components/<name>.css`.
- A handoff includes the tokens in the Design Tokens format (2025.10), `tokens/<skin>.tokens.json`, with pointers
  kept as references.
- The sample design uses the common component names (`button`, `text-field`, `switch`, `badge`, `menu`), keeps its
  rows and bar as patterns and shows the three token layers.
- Inspect shows a control's press name and where it leads, for each actor where they differ.
- The agent skill, the handoff's README and the guides describe this format: common component names, `variant`,
  `tone` and `size`, the four folders, the three token layers, presses, interactions, actors and flows.
- Agents: the outline lists patterns and interactions, and the new `renamePress` operation renames a press in
  markup, content, interactions and flows together.
- Components are placed as `<ui-name>` elements and filled with `slot="name"` into `<slot name="name">`; `bd-use`,
  `bd-slot` and `bd-part` are gone, and `data-k` is now `data-text`. Every screen is a folder.
- A control says only what was pressed (`press`, `data-press`); `interactions.json`, one per screen and one for the
  design, says where that leads. `data-go`, `data-move` and `data-opens` are gone.
- Flows list presses and where they end, and are played as an actor; actors list what they see and where they are
  taken instead.
- `patterns/<name>.html` holds the product's own shared pieces, beside `components/`; a component may not use one.
- A component only one screen places may be kept with it, as `screens/<id>/components/<name>.html`.
- A token may point at another, `{radius.pill}`, and follows it in each skin. Inspect and Styles in use name the
  token a style writes.
- Reviews stored in the first format are no longer upgraded as they are read.
- Checks finds a press no interaction answers, an interaction nothing uses and a flow that cannot be walked, each
  with its file and line. Such a flow says "no way there" in the panel, and Changes lists the flows whose path
  differs. `beetle-design design ways` also lists, for information, the states no press leads to.

## 0.96.0

- **Updating from a release before 0.95.0 needs 0.95.0 first:** update to 0.95.0, start it once, then update
  again. An older database is refused at start, with that message, and nothing in it is changed. The same goes
  for restoring a backup made before 0.95.0. A database at 0.95.0 is left as it is.
- The database upgrade steps before 0.95.0 are removed: a new installation creates today's tables at once.
- The first review of a design after a start waits less on storage: each stored file is read once however many
  ask for it at the same moment, and 48 at a time instead of 16.
- The code that read hover, focus and press rules, which no comparison has used since 0.95.0, is removed.

## 0.95.0

- **An approval now ends only when a person could see a difference**: in the picture or in the words shown. A change
  of roles, labels, screen reader text, hover or focus styles, the pointer, wrapper order or how a drawing is
  grouped no longer ends it. Pages that scroll are compared by their pixels too.
- A change to something scrolled out of view in a panel is now noticed where a box around the panel hides overflow.
- After upgrading, versions are compared again as they are asked for.
- The server keeps answering other requests while the operations of a large save are applied, and
  while the screens a direction's checkpoint changes are worked out.
- A save with many operations on large files is applied about a third faster.
- Saving a design with many new files in bucket storage takes half the requests, more of them at a time, and may
  take up to five minutes instead of one before the connection is given up.
- The left panel's filter applies to **Flows** too: it lists the flows that go through a state the filter lists.

## 0.94.0

- **Replay** in Play slides from the page before as the move did, where it could skip straight to the new page.
- An artboard grows or shrinks to its new place and size: Fit, Width, 1:1, + and −, another viewport,
  a panel, focus mode, and entering, leaving or switching a comparison. Pinch and wheel stay direct.
- A panel opened by a comment's pin or a finding's number moves as its button moves it.
- **Compare's Changes list** no longer reports an element as added and removed when it only has a new id, a new
  wrapper around it or has moved into a component, and looks the same.
- Its rows name elements as comments do instead of showing their addresses, and a list of hundreds stays light.

## 0.93.2

- Comparing two versions with thousands of changes no longer freezes the page: each screen's placed
  components are read once, not once per change at every render.
- A menu that was closed is always taken away; one could stay on the page until a reload.
- **Matrix pictures are made ahead**, in the background after a save and after an upgrade, instead of one by one as
  somebody looks. They are small WebP files the browser keeps, and those just outside the view are loaded early.
- A large `push` no longer fails with a server error when its files fill the web container's temporary folder.
- Design / Implementation moves the same way in both directions, whatever was visited before: a side
  that had last shown another view no longer slides to the new one while it comes in.
- Hiding or showing a panel beside screenshots moves them to their new place instead of jumping.
- Coming back to a view no longer plays its bar above the bottom bar in again.
- Pressing a second time during a move no longer leaves the compared stage blank, two copies of the
  right panel over each other, or a board in the wrong place.
- With reduced motion, pictures no longer fade in.

## 0.93.1

- "Changed since. Approve again." is no longer drawn over the next line of the comments panel when its comments are long
  enough to scroll.

## 0.93.0

- **Fixes the renderer in 0.92.0**, which drew no page at all: checks, comparisons, approvals that carry and pictures
  of a design's states waited 25 seconds and failed. Upgrade from 0.92.0; nothing saved was harmed.
- Pictures and checks made by the renderer set text as wide as browsers on macOS and Windows do. Linux rounded each
  letter to whole pixels, which made lines wider and could wrap a word that fits. Pictures are drawn again
  once after the upgrade.
- `beetle-design sync` also writes each component's style, as `components/<name>.css`; the app marks its elements
  with `data-bd="<name>"`. **With the updated command, a plain `sync --dry-run` fails until those files are
  written, and a file of your own at such a path is written over.** `--only tokens` behaves as before,
  `--only components` is new, and a command from before this is answered `tokens.css` alone.
- Comparing two versions counts changed, added and removed words: their elements are listed under **Looks
  different**, where it used to say "No visible difference". Text that is not shown does not count.
- **Show labels** no longer makes a Review's screenshots or the Matrix jump: they move to their new place
  as a design's board does.
- The design page of a project that does not exist says so once and stops asking. A network or server
  failure is still tried again.
- Saving a design gives no `data-id` to `<style>`, `<bd-slot>` or `<bd-part>`, which nobody can point at.
  Designs saved with such ids work as before, and losing one is not listed as a change and ends no
  approval.

## 0.92.0

- **Motion** in Play: a tab of the right panel lists what the last move moved, with each value and its
  token, and plays it again, slower or by dragging along it. Inspect shows the same for the chosen part, and for
  the page the motions that lead to it. It replaces the speed and Replay of the Play bar; `y` replays too.
  Moves a design makes with view transition names are listed part by part, and what does not move is left out.
- Flows are a section of the left panel, after Screens: choosing one starts Play on it, and the running flow
  lists its steps, done and now. The Play bar no longer has a Flows menu.
- Play is for interacting only. Its caption says "Interactive", a flow adds its goal, and Approve is off until
  Play is left. Restart goes to where Play began, also where the design has actors. The caption of the latest
  version says "v2" instead of "Live · v2" or "Design · v2".
- The Play bar holds Back, Restart, a flow's steps, View as where the design has actors, and Full screen.
  Full screen's bar has Back, Restart and the steps too.
- The numbers in the right panel's tabs are badges.
- No menu shows a title of its own; a section inside a menu keeps its heading. On touch, a project's version
  and date stand under its card's status instead of heading its menu.

## 0.91.5

- `tokens.css` has the colours that version 32 of the app's own design adds, for its drawn sample page.

## 0.91.4

- **Break UI** runs again. Since 0.91.3 every screen's run ended at once with "Break UI was interrupted".
- Screens a run could not try are one line for each reason, which opens on their names. When none could be, the
  run no longer says which browser it was tried in.
- With a screen chosen in Checks, Break UI is that screen's: what it says, its button and its run.

## 0.91.3

- **Break UI** tries screens kept as folders. It tried only the content that `content.schema.json` describes, so
  such a screen could drop out without a word; now every key the screen binds is tried, with its shape taken
  from the content where the schema does not describe it. A value is also drawn in the state it is tried in:
  the state's own data no longer replaces it. Saved results of folder screens are worked out again.
- Break UI says "the schema sets no limit" only of a key the schema describes, and stops looking for one fix after
  10 seconds, which on a large page could end the run.
- A **Structure** warning (too many elements, a picture loaded unseen) is said once for its screen. It no longer
  adds 1 to the number of every state and picture in Matrix and Review; Review's **Screen** side lists it.
- Every board in Review, the design's and the implementation's, stands in the middle of the stage. One larger
  than the stage opens at its middle and still scrolls to every edge. A long sheet of components opens at its top.
- An actor of a design's flows may name 500 places it is taken to instead, from 300.
- The Theme and Content menus of the left panel no longer repeat their name as a heading, so the first choice
  stands level with the row that opened them.

## 0.91.2

- Saving a design of hundreds of files into a bucket no longer says it failed after 30 seconds while the save is
  still under way. It is given 5 minutes, and stores 16 files at a time instead of 8.

## 0.91.1

- Checks opens every state of a large screen kept as a folder. With more than a hundred states it ran out of
  memory, said "Could not open" and retried without end.

## 0.91.0

- **Screens as folders.** A screen can be a folder of small files: an `index.html`, its views and dialogs,
  its states and its sample data, with words in `locales/`, page frames in `layouts/` and pictures in `assets/`.
  A state says which parts it shows and what data differs, and only that is put on the page.
  [How a design is laid out](docs/system/design-structure.md) shows it all. Designs written as before
  work and look as they did, and a design can move one screen at a time.
- Agents make new designs in this layout: the skill explains it with a small complete design, and says how to
  move an older design one screen at a time.
- **Checks** warns of how a design is built, only where a web standard or a widely used tool advises against it,
  and names that source: more than 1,400 elements, pictures loaded unseen or without a size, `data:`
  pictures over 4 KB, motion of positions or sizes, rules that match nothing or are written twice, `!important`, and
  `style` attributes. None stops an approval or a save.
- Checks no longer warns of controls, rows and blocks written by hand instead of as components: that is a design's
  own choice, not a standard.
- Empty, loading and error messages stand in the middle of their panel everywhere: in the left list, Checks,
  Findings, Comments, Changes and Inspect.
- In the left list a status such as "changed" is always whole. A long name is shortened instead, and pointing at
  it shows all of it.
- The sample design, Mossy, is laid out this way and looks the same. A new installation gets it; others keep
  the sample they have. Its state with a comment open, which did not load, now shows a comment box.
- A design may hold 2,000 files, from 600, and one save 2,000 changes, from 200; 4 MiB together as before.
- `data-vars` gives styles sample numbers from the content, such as a card's position.
- The `beetle-design` command sends and writes a design's `.webp` and `.png` files.
- Going from Implementation back to Design swaps the two, as the other way does. After a change of tab in Design,
  the slide between those tabs was played again.

## 0.90.0

- **Views slide** like pages: Review, Matrix, Checks and Home move left or right in the order of their
  tabs, while the bars and panels stay and glide to their new size. The right panel's tabs do the same.
- A view you go back to is still there: nothing is loaded again and it is scrolled where you left it.
- **Compare** moves between its ways: the boards grow, shrink and slide from where they stood instead of
  being loaded again.
- **Show labels** moves the bars, on and off: each grows or shrinks to its new size, its icons go to
  their new places, and the strip of names slides out from under it and back. The bottom bar moves the
  same way when Compare's ways open and close in it.
- Play's controls and the Opacity slider slide out from behind the bottom bar, and back.
- **Swipe** between a design and its screenshot is the one between two versions: drag from anywhere,
  with both sides named on the handle. The extra slider under it is gone.
- **Difference** is no longer a black page. It shows the page faint and grey with what differs in red,
  and the page as it is where nothing differs, for live designs and for screenshots.

## 0.89.1

- Switching views is quick again: a press waits at most a quarter of a second, and never for a picture. Pictures
  come in over a quiet fill where they belong.

## 0.89.0

- Switching views no longer flickers. What is on screen stays until the next view has drawn, and
  nothing fades to a blank on the way. Matrix, Home and Checks pictures arrive over a quiet fill,
  those close together at the same moment, and are there at once when you come back.
- Animation is now done by the Motion library, in place of the browser's view transitions, so it also
  runs in browsers without them. Marks slide, panels and the board move together, menus, dialogs
  and the comment box open and close, and between views the bars and side panels grow or shrink into
  their new places.
- On Checks the picture stays until the next one is in, instead of going blank.
- The Findings tab keeps its count while the next one is worked out.
- `beetle-design` takes an `http://` address for a name without a dot, such as `http://beetle-design-web:8080`,
  so a pipeline on the same container network can run `sync --dry-run`. Every other address still needs
  `https://`.

## 0.88.0

- `beetle-design sync` writes the approved design's `tokens.css` into your app: the newest named version, or
  `--version v30`, into `design/` or the folder you name. `--dry-run` writes nothing, says what differs
  (edited here, from an earlier version, missing) and exits with an error, for CI. A token that may only read
  is enough.
- The app takes its colours, fonts, spacing, radii and motion from its own design's `tokens.css`, under the
  design's names. It looks as before.
- A change on screen is one move. Nothing switches ahead of the rest, the board glides to its new place
  as a panel opens or closes, and lists that differ no longer show through each other. What closes now
  fades out, and the comment box no longer jumps into place.

## 0.87.0

- A flow can name its goal and the places it goes through (`goal` and `steps` in `flows.json`). Play then shows the
  goal, how far along you are and **Show me** (`n`), which rings the control that leads on, and says Done at the end. A
  press that leads nowhere briefly rings everything that can be pressed. Nothing is blocked.
- While states open, Checks shows **Retry now** at the right of the line that says which screen did
  not open, and no longer counts combinations processed beneath it. The changing line is announced to
  screen readers.
- Every dialog closes with the same small ×.
- Changes move instead of jumping. The chosen tab or switch slides to its new place; menus, dialogs
  and the comment box open from where they belong and leave faster; the side panel slides in and out;
  the bars and the left panel grow or shrink to their new size; hover colours ease. Nothing moves with
  reduced motion, keyboard shortcuts switch at once, and browsers without view transitions just switch.

## 0.86.0

- Checks finish much sooner. On a design of 345 states a first run took 10 minutes instead of 31,
  with the same findings.
- Checks says how many states have opened, and which screens did not answer, with a button to try
  again. The other screens go on meanwhile.
- Where two checks at a time are slow or fail, the rest of that screen is checked one at a time, so
  that opening a page does not wait for them. A check that runs out of time no longer restarts the
  browser other work is using.
- The first visit after this update can take longer: check results are made again once, on demand.
- A component that places itself to one side of the page, such as a menu, stands in the middle of the
  stage and is no longer cut off at the left, alone or compared.

## 0.85.0

- The app was compared with its approved design again, and what differed was brought back to it:
  spacing, sizes, colours and icons in Review, Compare, Checks, Break UI, Play, Variants, Inspect,
  Consent, Home and the hand off and export dialogs.
- Two versions of a design side by side stand 24 px apart and no longer reach under the right panel.
  Their captions name only the side and the version.
- A component's Uses are one even list, with what is open in strong type. Its Comments say how many
  are open, as a state's do. The caption over a component or a Stylesheet page has the dot of what
  is live.
- Comparing two versions of a design, Comment works on the newer version's page, Beside or Alone: the
  comment is the design's, on that version and the state on view, and its pins show there. In Swipe
  and Difference it is off and says why, for components too.
- A component or a sheet of them compared stands in a box as high as its drawing, not the stage.
- Below a desktop's width two versions compared stand one above the other, each at the full width.
- The Findings panel says "Checking…" in its heading until a state's checks are in.

## 0.84.0

- Coverage and missing previews can use either idle renderer page while a long check is running.
  Checks reuse the stylesheet index and still audit each drawing separately.
- Outlines on saved pictures (earlier comments and Checks) now cover only the part of an element
  that can be seen too. Inspect's margin and padding shading is cut where a window or a scrolling
  box cuts the element off.
- `GET …/design/review` takes `limit` and `cursor` and then answers one page of comments and
  decisions, unresolved comments first, with `total` and `next`. Without them it answers everything,
  as before. The MCP tool `read_review` and the command `design review` now answer pages of 50:
  pass `cursor` (`--cursor`) with `next` for the rest.
- The first visit after this update can take longer: saved pictures and check results are made again
  once, on demand.

## 0.83.1

- An outline over a live design now covers only the part of an element that can be seen, not all
  of one that a window or a scrolling box cuts off. Nothing is outlined of one wholly cut away.

## 0.83.0

- Saved previews can load immediately after a worker restart with the bundled
  browser, even while the drawing queue is full. On-demand previews save
  thumbnails too. Matrix reuses unchanged pictures across versions, including
  narrow views of secondary themes.

- After comparison, background Checks can use both existing worker pages when
  CPU and memory allow. Unchanged drawings can reuse Checks, Styles in use and
  previews across checkpoints. New drawings can supply the next comparison
  before Checks change the page.

## 0.82.1

- The line of an ended approval stays on one line beside the Screen/State switch, and what follows
  has the panel's full width.

## 0.82.0

- An approval that has ended says **Approved at v25** and, under it, **Changed since. Approve
  again.** Who approved it and when are on its hover label. It no longer lists files or offers
  Undo, and the text has the panel's full width under the Screen/State switch.
- Comparing a component or a sheet has the **Changes** tab: each thing that looks different,
  outlined on Before and After and scrolled to, with `j` and `k` to step through. Parts that only
  moved on the sheet are not counted.
- While comparing a screen, **Looks different** stands above **Changed in the files** in the
  Changes tab. `j` and `k` follow that order, and the first line that looks different is chosen
  once both pages are measured.
- At tablet width the side panels reach down to the bottom bar when it has one row.
- A finding on a screenshot says **Error** or **Warning**, the words Checks uses, not axe's
  own “serious” or “moderate”.

## 0.81.0

- Matrix, Home and Checks reuse pictures saved during comparison and Checks. Cached
  pictures can load while the worker draws a different preview. Preparing pictures
  adds work to the first comparison and check of a version.

- Break UI can work alongside Checks for the same project. Checks uses the elements
  returned by axe and avoids measuring the page twice when no hidden content can be removed.
  The worker now allows Checks the full 30 seconds the frame permits.

- The worker draws both versions side by side in sandboxed Chromium Headless Shell.
  It shares the current PNG with previews. Compose now allows two CPUs
  and 1 GiB of memory. Update the renderer seccomp profile alongside the image.
  After upgrading, comparisons, Checks, Styles in use and Break UI use fresh results.

- Accessibility checks spend less time scanning hidden menus and lists. The worker reuses
  parsed CSS selectors across drawings and keeps fewer hidden elements for axe to inspect.

- Saved versions finish comparison before the worker runs missing Checks and Styles in use.
  Those reports can arrive later because they now draw their own pages. Checks use the
  same smaller inactive branches as comparison and read visibility and CSS dependencies together.

- Comparison sends fewer elements to browser layout on screens with many inactive states.
  The worker keeps content that selectors, controls and accessible names can reference.

- The worker copies list markup only for rows it fills. Layout and reduced motion checks
  skip measuring descendants of inactive states while keeping them available to CSS and
  accessible names.

- The worker reuses component styles when switching between the two versions under comparison.
  List rows skip unrelated attributes during binding. Worker logs break page load time down
  into steps, including the first animation query that can trigger layout.

- Accessibility checks spend less time reading styles on screens with many hidden states.
  Worker logs separate page preparation, rule execution and restoration.

- Every drop-down is now one control, drawn as in the design. In Inspect, **Part** has room around
  its arrow and rounded ends, as in the Audit filters, and so has the variant choice in Review.

- Installation and the account menu call the sign-in provider by the name set in
  `BEETLE_DESIGN_OIDC_NAME`, not by its host. The host still shows when no name is set.

## 0.80.0

- An approval of screenshots now ends when a newer revision looks different: a screenshot that
  differs visibly, or one added or removed. Review says what changed and who approved before it,
  Home and `review.json` follow the same rule, and `review.json` lists these cases under `lapsed`.
  The screenshots are compared in the background after the upload; until then a case reads
  comparing, not approved. Approvals made earlier are judged by the same rule, so some will no
  longer read Approved. The database is upgraded on start, and an earlier release cannot open it.

## 0.79.0

- The app follows the latest approved design on every screen: bars, screen list, right panel, comment
  cards, menus, dialogs, messages, Matrix and Checks.
- Comments, Findings, Changes and Uses are underlined tabs that stay in view, and **Screen** or **State**
  is a small switch on the line under them.
- Implementation Review has the **Screen** and **State** switch that Design review has. Screen lists
  the comments and findings of every state, says how many states are approved, and approves the
  rest in one press.
- You can edit your own replies, and what you said was still wrong on reopening, while the comment is not
  resolved, on comments of a design and of screenshots. Agents do the same with `edit_reply`,
  `design reply-edit` or in `review.json`.
- Play's controls, and the slider of Swipe and Opacity, float above the bottom bar over the button they
  belong to. The bottom bar keeps its shape and no longer drops controls while Play is on.
- **Show labels** puts the names on a strip below the top bar and the bottom bar.
- **Inspect** shades the chosen part's margin and padding, each side with its length.
- Comparing screenshots shows every capture of an ambiguous pair side by side, and Difference shows After
  beside it. On a tablet the right panel stays while comparing and the pictures stand above it.
- In Matrix, a section's name opens Review and a design's cells count their own findings. In Checks, a
  broken page carries the numbers of all its findings.
- Fixed: Break UI was missing from a design's Findings with **State** chosen.
- Fixed: checks reported a missing title and language on every screen. That was the renderer's own page. All
  design checks run again once after this update.
- Fixed: a component or sheet on the stage twitched between two sizes, and the comment box could open
  behind the screen list on a narrow window.
- Where a later comment ended an approval, the line above Approve says who had approved and when.

## 0.78.0

- In **Compare with design**, **Approve both** approves the screenshots and the design version beside them in
  one press. It used to approve only the screenshots and did not say so. Where only one side can be
  approved, the button names it and the line above says why.
- Where Approve is off, the reason stands above the button. It used to show only on hover.
- **Inspect** works with a component, a component sheet or a Stylesheet page on the stage, as on a
  screen: part names and sizes, details, distances and **Comment on this**. Play stays off there.
- Inspect goes along to another component or Stylesheet page, as it does to another screen.
- After a save, the current version is compared before older pairs that were asked for. Approvals used to
  wait behind them.

## 0.77.0

- **Compare with design** lists the comments of both sides in the Comments tab, under **Design** and
  **Implementation**, and counts both there, on the top button, in the left panel and in its
  open-comments filter. A design comment shows as soon as it is saved, and a design pin opens it in the
  same list. Elsewhere each side has only its own.
- Swipe in Compare with design has the slider in the bar that Opacity has. It moves the same line.
- Pictures being compared stand in the middle of the stage's height.
- **Export comments** is an icon in the Comments tab, no longer at the foot of the left panel.
- An approval carried from an earlier design version shows at the foot as approved, with its version
  and **Undo**. It used to ask for approval again.
- `BEETLE_DESIGN_OIDC_NAME` (optional, up to 40 characters) names the provider on the sign-in button. Without
  it the button names the issuer's host as before.
- **Show labels**: icons and names stand in tiles of one height, the selected background holds
  both, and nothing is cut off.
- A review, design or variant that cannot be loaded says so in the middle of its place, with **Retry**.
  Empty hints are centred too, and a state without a screenshot has the drawn empty state.
- Every short message in a bar has a coloured dot: red for a failure, yellow for a warning, blue for
  information.
- Break UI's results are one line each, with the action at the right.
- The handoff dialog offers **Try again** in the place of Download when it could not be read.
- A finding's details stay within the stage and no longer open under the right panel.
- Fewer words in the Help menu, in **Service accounts** while there are none, and in a comparison that
  could not be loaded.

## 0.76.0

- A comment can be added on any element of a large screen. On a screen that places more than 2,000
  components, the server knew only the first 2,000 and refused a comment on the rest. It now counts
  each level of nesting by itself, as the drawn screen does. The same count is used for a
  component's uses, a screen's changes and the handoff.
- **Make next version** asks in fewer words: the picks, what else they change, and that the variants
  are closed. When a variant changed meanwhile, the title says the next version was not made.

## 0.75.0

- A design's review panel has two tabs, **Screen** and **State**. Comments, Findings, their counts and
  Approve are about the one that is open. State is the one on view. Screen lists the comments of
  every state with the state's name, Break UI's findings and how many findings each state has.
- **Approve** on the Screen tab approves every state that still waits, after asking.
- `PUT /design/approvals` takes states without a component or page.

## 0.74.0

- A comment on a design's screen shows, with its pin, only on the state it was made on, and where a
  fix answers it. It used to show on every state of that screen.
- Home shows Add project to an Admin while the projects open, and while they cannot be read.
- The render worker says in its log where a job's time goes: one JSON line at the end of each
  comparison, pass of checks and Break UI run, and one a minute while it runs. It counts states and
  drawings asked for, known, skipped, drawn and finished, cache hits and failures, and times
  drawing, screenshots, decoding, accessibility, layout and style checks, Break UI's baselines and
  stress fixtures, and garbage collection.
- The backend logs each try of a queued comparison, with the whole time a version took over all its
  tries ([fields](docs/system/services.md#where-a-job-spends-its-time)).

## 0.73.0

- **Approve** opens the next state, component or Stylesheet page that still needs an approval, in
  the order of the left panel and within its filter and search. A comparison stays on. With none
  left, or when the save fails, it stays where it is.
- Holding `a`, or pressing Approve twice quickly, approves once.

## 0.72.0

- The design's Review, Checks and Matrix match their drawing in more places. Empty and error
  messages stand on the chosen surround with their picture; a case the design lacks keeps its
  comments; comparing variants with nothing to draw keeps the screens and the bar.
- Comparing screenshots, with an earlier version or with the design, keeps the comments and Approve
  panel open beside the pictures. Below 1240 px, where it would cover them, it starts closed.
- A comment's picture of an earlier version, of a design or a screenshot, is folded behind **As it was**.
- A long comparison is no longer stopped after 30 minutes, only when the render worker has said
  nothing for five, and a try that saved results no longer counts toward the three. A state that
  does not load is left out; since 0.71.0 it ended the whole comparison. A comparison that a save
  replaces no longer makes the next one fail its first tries.
- A Matrix cell whose picture cannot be drawn says so instead of showing a broken image.
- A comment card's first line is one row. Copy link says so above the bottom bar, and a refused copy
  offers the link at the top right.
- The selected comment, element and pin are blue. Reply and Reopen are aligned left, errors are red,
  and the Focus and Content icons no longer read as others.
- A component being compared lists the screens that use it, and its regions count is marked.
- Matrix column headings wrap, Members shows "Set by organisation" whole, and Break UI lists
  "Empty" once.
- A menu no longer opens under a pointer that has not moved, so the first press on a page in Play is
  not lost to it, and the stray empty label under the bar is gone.

## 0.71.1

- The render worker of 0.71.0 could not start Chromium, so no comparison, check or preview was
  drawn. Its seccomp profile now allows `chroot`, which Chromium's sandbox uses inside its own
  user namespace, and Chromium no longer writes the shader cache that ended its graphics process.
  Replace `renderer-seccomp.json` as well as the images.
- The worker may run 512 processes and threads instead of 160; a comparison uses up to about 220.
  It asks Chromium to close and kills it only when it does not, waits for one to end before the
  next starts, and clears any process left behind.
- Publishing more than about a thousand screenshots to S3 storage no longer fails with
  a 502 at the end. The last step may take five minutes.

## 0.71.0

- The required render worker now runs Coverage, Checks, Styles in use and Break UI.
  Checks reuse comparison drawings after the verdict. Saves fill missing results,
  including on the first version. Break UI streams progress when requested.
  The results upload endpoint has been removed. Update the backend, viewer and worker together.

- Home, design Matrix, earlier Review comments and saved screen previews in Checks reuse
  the comparison worker's PNGs. The design files route no longer supports `?preview=first`.
  Use the version's `/preview` endpoint for a picture.
  Thumbnails are scaled from the saved viewport, and the magnifier requests the original.

- A required, isolated Chromium worker now compares saved design versions. Review and Variants
  read its results. Previously saved browser comparisons are recomputed before approvals carry
  across changed screens. The worker reuses expanded screens and their content binding
  positions, reads version data in one pass and collects detached pages during long
  comparisons. It reads geometry and matches class-based interaction rules during the
  fingerprint walk and skips screenshots that cannot affect a comparison. It groups
  checks for generated button content and avoids redundant style reads on hidden elements.
  Install the new worker image and renderer-seccomp.json with Compose.

## 0.70.0

- Compare with design takes comments: a press on the design comments on the design, a press on the screenshot on
  the implementation, and each shows its own pins. In Swipe and Opacity, Comment is off and says to use Beside.
- Import, Export and the shortcuts open in the middle of the window, as other dialogs do. While Add project follows
  an upload, the uploads panel no longer repeats it.
- Styles in use matches the design more closely: taller rows where a value is used, states indented under their
  screen, counts in small type, type specimens on one baseline, tokens first among sizes, and no "not a token"
  key where every value is a token. A near twin opens as "… look the same".
- A problem in Checks steps through the places it happens, or picks one from a menu, instead of a chip for each;
  every place is listed, and Open in Review stays in view at the foot.
- Review of screenshots and Compare on variants have the design's left panel: one search with the filter inside
  it, then the screens. The number on the filter icon is gone; its menu says how many.
- A design's Matrix shows each group of screens under its name.
- Matrix says so when a link asks for Changed since and the project has one revision, instead of an empty or
  unfiltered grid.

## 0.69.0

- Approving a component or Stylesheet page also offers the waiting states of screens that use it when something else
  changed there too, and says what. Each gets an approval of its own; **Undo** takes them back.
- An approved component or page says how many states using it still wait, with a button to approve them.
- API: the design review answers `mixedChanges`, and `PUT /approvals` takes `states`.

## 0.68.2

- Compare works from the bottom bar of a component or Stylesheet page, against the version before.
- The versions menu compares the draft with the newest named version, and comparing from it keeps the component or
  page on view.

## 0.68.1

- A page of components scrolls while two versions are compared, and zoomed in, its two sides no longer cover each
  other.

## 0.68.0

- Play has **View as**: a design may name up to 10 people in `flows.json`, each with a start and the places that
  differ for them. The page says "Not drawn for <name>" where nothing is drawn for that person.
- The bottom bar stands in the middle of the window, and the side panels end as far above it as they start below the
  top bars.

## 0.67.0

- Installation's Members: a person without an installation role reads "Set by organisation" instead of "None", and
  each of their organisations is a link to its own Members, where that role is changed.
- Checks: a screen with no problems says so in the middle of the panel, for designs and implementations alike.

## 0.66.2

- After a start, the backend prepares the review of the five designs worked on last, so that the first person to
  open one no longer waits for it. It also reads far fewer files from storage twice.

## 0.66.1

- A design's comments and approvals are answered much faster once they have been read once.
- The first such answer after a restart takes less memory, and Node may use 70 % of the backend
  container's memory instead of half, so that it no longer runs close to its limit.

## 0.66.0

- A design opens at its newest named version, in every view and on Home, instead of at an unnamed
  draft nobody can decide on; a design with no named version still opens at its head. Choose the draft
  in the version menu to follow it as it is saved (`version=draft` in the address). Flow links given to
  agents name the draft.
- Adding or changing links no longer asks for approvals again when the target is given as a property
  (`go="inbox"`, `data-attr-go="key"`) or taken from content (`data-attr-data-go`), nor in a design
  with a style such as `.row[data-go]`, except on the elements that style can match. Changed components
  leave links out too.
- On upgrade, stored approvals stay. Screens with such links are compared by what is left, so kept
  browser comparisons of them are made again when a Reviewer opens the design.

## 0.65.1

- The newest named version can be approved again while a draft after it exists. Any save after naming a
  version made it read only.
- Setting one value in a JSON file of a design keeps a file written on one line that way. A large one
  could be refused as larger than 256 KiB, for its new indentation alone.

## 0.65.0

- A list's rows can carry their own attributes: `data-attr-*` also fills `data-<name>`, `name`,
  `maxlength`, `readonly`, `data-go`, `data-move` and `data-opens`, and `data-attr-<property>` on a
  `bd-use` gives that use's property from the content, row by row. A screen, state or motion the
  content names and the design does not have is refused on saving.
- A row can hold one list of its own with `data-each`. Before, the inner list was not repeated: its
  markup was drawn once from the outer row. A list inside that one is now refused.
- `data-when`, `data-attr-*`, `data-mark-*`, `data-bind-*` and `data-v` on the `data-each` element
  itself now work; before they were ignored. `data-k` there is now refused.
- A design that uses either of the last two is drawn differently after the update without a new
  version, so its approvals stay though the picture changed. Look at those screens again.

## 0.64.0

- Checks finish much sooner on screens that hold many menus, sheets and states in one page: 1 to 1.5 s
  in place of 8 to 13 s for the accessibility rules on such a screen, and seconds less where the same
  look also serves Break UI.
- A design, its review, a version's files and a screenshot revision are sent compressed, often at a
  fraction of the size. A deployment with its own Nginx configuration must update the location in
  `web/container/nginx.conf`.
- What a browser finds is sent about every 5 s in place of every 1.5 s, so a comparison makes far
  fewer requests and other open pages read the review again less often. It still goes at once when a
  comparison ends and when the tab is hidden or closed.

## 0.63.0

- **Styles in use**, first at the left of a design's Checks: the colours, type, spacing, radius and shadows its
  screens really use, each with how many elements have it, and which of them no token gives. Choose one to see the
  screens and states that use it. It also shows the widths the styles react to.
- Checks warn of two colours that look the same, a font the design does not name, and offsets set on an element
  that is not positioned.
- Checks and Break UI group baseline measurements by viewport to reduce frame resizes.
- Leaving Matrix immediately releases its previews. Returning to the same version restores
  the scroll position. Scrolling drops component templates and styles that previews no longer use.
- Comparing versions groups up to 16 states by viewport to spend less time resizing hidden frames.
- Review, Checks and Break UI share up to two hidden pages. A new draft cancels obsolete
  drawings. Matrix gives visible cells in the scroll direction priority.
- Coverage reads components, lists and bound content in a background worker. Checks can
  skip a clean text scan and share a page with Break UI for matching measurements.
- Review can reuse previously rendered sides of a comparison across tabs in the same browser.
- Opening another version can reuse unchanged files already available in the tab.
- An open page no longer asks for the list of uploads every 2 seconds for as long as an unfinished
  upload exists. It asks that often only on Home or for this tab's own upload, and once a minute when
  nothing has moved for three minutes.
- Saving no longer costs a second request: the page asks for its session check token once.
- Opening a project again no longer downloads its screenshots' revision when it has not changed.
- The Matrix tools bar is as tall as what is in it, with no empty second row.
- An open screenshot review no longer downloads the whole review every 30 seconds while it has not
  changed.

## 0.62.0

- Saving a design no longer holds up every other request: the whole-design check is far quicker (about
  0.14 s instead of 1.2 s for a design of 360 files) and lets other requests be answered while it runs.
- A state added since its screen was approved is no longer shown as approved when versions are compared.
  The review now answers one decision for each state a whole screen's approval covers.
- A state with no screenshot says **no screenshot**, no longer "not implemented": the app cannot know
  whether it is built.
- A few controls no longer show the browser's own font, and headings and bold text are no longer heavier
  than the rest of the app.
- On PostgreSQL a save writes its files in two statements, not two for every file.
- An open design shows a change as it is made: a comment, a decision, a new version or a variant, from the page, an
  agent or the command, without waiting for the next check. The page no longer asks every few seconds while nothing
  changes. Behind a proxy that holds long answers back, it goes on asking as before.
- While one browser compares a new version, its other requests for the review come about every 15 seconds instead of
  every 5.

## 0.61.0

- Checks warn where screens are not made of their design's components: controls written by hand, list and table rows
  written out one by one, and the same block in three places or more. Each names where it is, and the component to use
  if there is one. They are warnings and stop no approval.
- A `data-piece` component that uses a component or holds a control is checked too; only pictures are passed over.
- A state added after its screen was approved is no longer listed to be approved again. It is undecided, unless it is
  found drawn the same as an approved state that moved there.
- **See the design**, where the implementation has no screenshot, is readable in the light theme; it was white on white.
- The server no longer runs out of memory while a design is being saved and reviewed: what it keeps to answer
  faster is bounded by size, and no longer holds versions it has read. Asking for a review again is much quicker.
- An open Review no longer downloads the whole review every few seconds while nothing changes.

## 0.60.0

- Checks and Findings say what in a design still moves for a reader who asks for less motion: a motion, a transition
  or smooth scrolling its styles do not turn off. Fades and colour changes are not reported.
- Once approved, the foot of the right panel says **Approved** with the time small beside it, and who approved on the
  line below.
- The names of groups in the list of screens look like the screens beside them.

## 0.59.0

- Matrix starts drawing visible cells as soon as the grid mounts. Quick returns from Review
  or Checks reuse the same previews for up to 2.5 seconds on larger machines.
- An interrupted page download offers Reload. A failed version read leaves approvals pending
  while the browser retries. Approving one state preserves other completed comparisons.
- Review waits a second after input before checking the selected state. A state that could
  not be compared no longer appears changed because a neighbouring state changed.
- Review compares the selected state first. Checks starts as each combination loads, and
  Checks and Break UI avoid long waits for hidden frames to resize.
- Home gets version labels and thumbnail links in the project list, loads smaller previews and
  opens project code on demand. Design cards show the last completed load check for that version
  in this browser when available.
- Design updates load progress without copying prior answers or redrawing the workspace.
  Review updates findings for the selected combination.
- Home and the design Matrix mount nearby rows and keep the focused row available.
  Use the in-app search to find items outside the window.
  The Matrix draws only visible cells and releases spare frames after scrolling stops. Earlier approvals are compared
  in batches and inactive designs are released sooner.
- Screenshot previews and Review keep separate cache entries so a thumbnail read cannot replace a review.
- The command line gains `beetle-design revision preview`: a revision's first screenshot, small, in light and dark.
- Fixed: comparing versions for **Changed** is no longer slowed down by the browser. Its hidden page counted as out
  of sight.
- Fixed: **Changed** says how many states are still being compared under what it lists so far. It said so only
  while it listed nothing, so a list that was not finished looked complete.
- Internal: a contract's schema can hold another by its file name, so the shapes of comments, approvals, directions and
  members are written once; and `uniqueItems` works on items of any type.

## 0.58.0

- Changed: under **Changed**, states that only components and Stylesheet pages changed are looked at on
  them, however many changed each, not listed under Screens. One link counts them all, each part says
  how many states wait on it, and **Approve** says how many also need another part.
- Fixed: a component's page draws a kind made for another ground, such as white text for a dark
  stage, on the page's ink, so that it can be read.
- Changed: an answer to a Break UI finding that stands for several fields now covers each of them.
  When another field joins the finding, it is listed again and says which fields are not answered for.
  Answers given before hold as they did. Screens are looked at again.
- Changed: every comment from an earlier version, on designs and implementations, has a small picture
  of how it was and **See it as it was**, not only one that moved or whose part or screenshot is gone.
- Added: a comment on a list's row says which row ("On Task row 3"), and its pin follows the row in
  later versions. A press on a row now pins to the row, not to the list. Agents get it as
  `element.row` in the review and the handoff. Comments made before stay as they are.

## 0.57.0

- Added: a screen's compare view has previous, the place and next at the panel's foot.
- Changed: a design Review's headings are small capitals, and Screens counts the rows it lists.
- Changed: while an implementation is compared with its design, the top bar reads the version,
  "vs", and the design's version, which can be changed there.
- Fixed: a component's page draws what a use's `data-` attributes ask for, as a screen does, and
  shows a pressed or disabled use beside a plain one.
- Changed: while comparing, "vs" stands between the two versions and each has its own picker, for
  designs and implementations. A design's earlier version can be changed there, or the comparison
  stopped.
- Added: while comparing, a component or Stylesheet page is shown before and after, with its uses,
  comments and Approve.
- Changed: under **Changed**, states that one component or page alone changed are looked at on it, in
  Components or Stylesheet ("5 states"), not listed under Screens.
- Changed: approving a component or page that alone changed states asks whether to approve them with
  it or the part only; "Also settles N states" above Approve is gone. `alone` on `PUT …/approvals`,
  `approve_parts` and `beetle-design design approve --alone true` approves a part only. No database
  migration.
- Removed: sorting the Components list by use. It lists them by name.
- Changed: a design's Review has one search and one filter for Screens, Components and Stylesheet,
  under **Theme** and **Content**, instead of a pair for each section. The number on the filter icon
  is gone. Implementations are as before.

## 0.56.0

- Changed: Break UI looks at text at 200 % and right to left at every size of a design, not only the
  widest, and at every size as designed. A finding names the sizes of a condition when it does not
  show at all of them. A run takes longer (with two sizes, about a quarter more, two fifths with right
  to left), and screens are looked at again.
- Fixed: a long screen, state, theme or size name no longer makes the Matrix's filter panel (designs
  and implementations) or the places of a problem in Checks scroll sideways; it is cut, and the hover label tells it whole.
- Added: `BEETLE_DESIGN_TRUSTED_PROXIES` names the proxies in front of Design whose
  `X-Forwarded-For` is believed, so the per-address limits, **Sessions** and **Audit** see each
  visitor's own address instead of the proxy's. Unset by default, which changes nothing
  ([behind a proxy](site/src/content/docs/guides/network-access.md)).

## 0.55.3

- Fixed: **Changed** and lapsed approvals counted states that look exactly as before, where only the
  grouping inside an icon or drawing differed (`<g>`), or a side panel stopped scrolling sideways.
  Comparisons are made again on the next visit; approvals that carried because a state was found the
  same still carry.

## 0.55.2

- Fixed: the first opening of a design's Review could take over a minute and hold up every other
  request, after a restart and after each save, where many approved states had changed or moved. It
  now takes about a tenth of the work and lets other requests run in between.

## 0.55.1

- Checks wait until you are still before they run, so stepping through states in Review is not
  held up by them.
- The guide to connecting an agent says how an agent builds a design: tokens, components, sheets, screens and
  states, edited in place.

## 0.55.0

- Components, sheets and Stylesheet pages are approved as states are: **Approve** and Undo at the foot
  of the right panel, their marks in the list, and the same filter choices as Screens. A sheet is
  approved in one go. Approving a changed one keeps the approval of the states that changed only by it; they stay
  under **Changed**, "changed by Button". A state changed another way too still needs its own.
- The API, the CLI (`design approve`, `design unapprove`) and MCP (`approve_parts`,
  `clear_part_approvals`) do the same.
- The database gets a new table; an earlier release does not open it afterwards, so back up first.
- A design's Matrix takes much less memory. Finding the states that do not load no longer draws
  every state in a hidden frame, and the grid keeps only as many live pages as it can show.
- In a design's Review, stepping to another screen draws in the page already there instead of
  loading a new one.
- The first project list after a restart parses a design's files once for all the versions its
  approvals name, not once for each.

## 0.54.0

- **Stylesheet**, a third section of a design's Review panel: pages for its colours, type, spacing,
  radius, shadow and motion, drawn with the design's own values in the theme chosen, with what changed
  since the last named version. **Play** runs each motion. Only pages with something in them are
  listed.
- **Icons** and **Artwork** pages in the Stylesheet: every kind of a component named `icon`, and every
  component marked `data-piece="artwork"`. These are no longer listed under Components.
- Comment on the Stylesheet: on a colour, type style, spacing, radius, shadow or motion, on a page,
  or on one icon or artwork. Agents are told which token or drawing to change. Each page's row says
  what waits on it, and the filter has **Open comments** and **Fixed, check it**.
- In a component, an element with `data-kind="back"` is put on the page only for a use whose `kind`
  is that: an icon component no longer puts every shape, hidden, into every use. Changing one icon
  marks only the screens that draw it.
- Stylesheet pages are laid out to the stage's width at 100 %, not as a shrunk screen. Artwork that
  the design shows only in a certain place or theme is shown there too.
- Screens can be put in named groups that fold in the side panel: add `group` to a screen in
  `states.json`. Grouping changes nothing that is drawn, so no approval lapses.
- Component sheets: components that name the same `<template data-sheet="…">` are one row in
  Components and one page, each under its own heading with its kinds side by side. Comments stay on
  their own component, and a link to one opens the sheet at it. A menu or a dialog that a state opens is shown on its sheet,
  in its own place.
- Fixed: on a component's page, the top bar's Review tab goes back to the screen under it.
- Fixed: a zoomed design board no longer leaves the surround behind the panels unpainted.
- The instructions agents follow begin with a way of working: tokens, then components that are reusable parts, then
  screens; edit the design live; check what changed.
- A component whose `<template>` holds more than one element is refused on save, instead of showing only the first.
  Stored versions still open.
- Fixed: the review and the handoff of a design with more than 100 states on one screen could not be read.
- The refusal of too many states names the screen, the limit and the installation's version.
- Comparing with an earlier version, the Changes tab lists what concerns the screen on view; a press shows the rest.
- Compare variants with Play keeps the bottom bar in one row in narrower windows.
- `beetle-design design create .` works, and files in hidden folders are left out.

## 0.53.1

- `<template data-piece>` marks markup that is no component, such as a picture or a page frame: it
  works as before but is not listed or counted as one, and Inspect names the component around it.
  `<template data-sheet="…">` is accepted for sheets of small components, not shown yet.
- A component's right panel has a **Uses** tab beside **Comments**, open first: each kind with its
  number of uses and the screens that use it, a press opening one in Inspect. The stage no longer
  counts uses under the component, and names kinds only where there is more than one.
- The headings of **Screens** and **Components** keep their filter and sort icons while folded, and
  choosing there opens the section. A filter chosen for Screens while a component is on the page now
  stays when the page goes to the first screen in the list.
- Fixed: the side panel of a design's Review could be scrolled past its end, which moved previous and
  next to the middle over an empty area.
- A screen of a design may have up to 200 states; it was 100.

## 0.53.0

- A design's Review lists its components: **Components** is a section under **Screens** in the side
  panel, one of the two open at a time. Its rows are marked as states are (open comment, fixed,
  changed since the last named version) and say how many screens use it where there is nothing else
  to say. Filter it, search it, or sort by name or use. A component picked stands alone on the page,
  live, in each kind the screens use.
- Comment on a component once, instead of on each screen that uses it. Such a comment has
  `component` (and `variant`, the kind looked at), counts on no screen's status, takes no `move`, and agents see it in
  the review, over MCP, in the CLI and in a handoff. No database migration. An earlier release
  reads it as a comment on the screen its content came from.
- Inspect names the component a part comes from, lists the screens that use it, and outlines its
  other uses on the page.
- Checks warns of a component that nothing uses, and of markup that copies a component by hand.
- A comment keeps its history: fixed (by whom, with the note), reopened (with what is still wrong),
  replies and resolved. With more than two steps the earlier ones fold. On designs and screenshots.
- **Reply** on any unresolved comment; it never changes the status. While an agent's reply is last,
  the comment says it asks and waits for your answer. **Reopen** asks "What is still wrong?".
- API: `POST …/design/comments/{id}/reply`, and `reopen` takes `{ text }`. MCP: `reply_comment`, and
  `reopen_comment` takes `text`. CLI: `design reply`, and `design reopen --text`. Comments, the
  handoff and the comment export carry `history`; `review.json` takes appended replies.
- No database migration. An earlier release cannot show a comment that has a history (its page
  refuses the whole answer), so back up before upgrading and do not go back after commenting.
- A state that moved to another screen or was renamed and is drawn the same is no longer listed as changed, and keeps its approval.
- The comment box is narrower (300 px) with a smaller title, and says what is wrong under the title.
- In Compare variants, a variant without the screen on view has **Open all screens**.
- Pointing at "1 / 5" under the screens says whether it counts every state or only the filtered list.
- Comparing a design with an earlier version, the changes are a third tab of the right panel,
  **Changes**, beside Comments and Findings. The left panel stays the list of screens, and the state
  on view can be approved there.

## 0.52.0

- While Play is on, the bottom bar has Back, Restart, the design's flows and Full screen; after a
  press moved from one screen or state to another, also Replay and a speed (1×, ½×, ¼×). Keys `u`,
  `o`, `y` and `m`. Full screen is the page alone with Back and the way out. Escape now leaves full
  screen, then closes what a press opened, then leaves Play. The same bar plays a variant alone in
  Compare variants, where links now work.
- A comment started right after a move keeps it (`move`: from, to and motion) and says it, with a way
  to see it again. The API, MCP, CLI and handoff answers carry it. No database migration; an earlier
  release does not understand a comment with a move, so do not go back to one after making such.
- Single-key shortcuts work in Play with the focus in the page too.
- In a narrow window the bar leaves out the surround and then the zoom choices while Play is on, to
  stay in one row.
- Inspect's **Goes to** row opens the place.
- From 1240 to 1440 px the bottom bar starts further left, to make room.
- Compare variants no longer lists as a variant's what only today's design added, removed or changed
  since the variant began. A variant changes a state when it draws it differently from the version it
  began from; "N variants" counts the same way. Where today's design has moved on, "Same here" reads
  "Not changed here".

## 0.51.0

- Approve in a design's Review approves only the state on view, not every state of its screen. Each
  state has its own status, a comment ends only its own state's approval, a screen is approved when
  every state is, and a change in one state no longer lapses the others' approvals. Approvals made
  before keep counting for the states their screen had. `PUT` and `DELETE
  /design/decisions/{screen}`, `design decide` and `undecide` (`--state`) and the MCP tools take an
  optional state; without it they mean every state. The review answers `stateStatuses` and
  `lapsedStates`. No database migration.
  An earlier release does not understand a state's approval, so do not go back to one after approving.

## 0.50.0

- In Compare variants, who is editing a variant stands at the end of its description, the dot beside the name.
- The side panel's All, Needs you and Changed buttons are now one line: **Screens**, with a filter
  icon. Point at or press it to show only open comments, fixes to check, what changed, what to
  approve again or what is not decided, each with its count.
- Each state in the list says why it waits, and previous, next, `j` and `k` go through what the
  filter shows. A state is under every filter that holds of it: Changed keeps one that also has a
  comment or is already approved.
- A search under that line finds a screen or state by name within what the filter shows; Enter opens the
  first, Escape clears it.
- Pressing the open screen in the side panel folds its states away; pressing it again brings them back.
- Every design in Compare variants has an **Open** button, and pressing its picture opens it. A press
  no longer starts a comment while several are shown; press `c` for that, or open the variant first.
- `l` now switches between all screens and those with open comments.

## 0.49.0

- A pinch or Ctrl/⌘ + scroll no longer zooms the whole browser page on any review screen, its
  waiting and error messages included.
- Compare variants zooms like Review: pinch, Ctrl/⌘ + scroll, + and −, Fit, Width, 1:1 and the
  percentage.
- Compare variants and Compare with an earlier version have Review's bottom bar, with surround,
  Focus and Pin.
- Both can also show one page alone, swipe between two pages or show their difference.
- Compare variants shows only the variants that look different in the state you are on, and names
  the others.
- Its side panel lists the states any variant changes and says which variant; a screen or state that
  looks the same says so.
- Play can be pressed while all variants are shown: it plays the one in focus, and leaving it brings
  them all back.
- Designs with variants open much faster, and finding which screens a variant changes no longer
  holds up everything else on the server.
- Scrolling the Matrix of a large design takes much less memory and processor time: the same pages are
  used again as cells come into view. A cell may show **Drawn when scrolled to** a moment longer, and
  while you scroll very fast, new cells are drawn once you slow down.

## 0.48.2

- A design with thousands of content fields, or with many components, opens Review much faster and
  takes less memory while it is drawn and compared.
- Loading every state and comparing versions wait while you click, scroll or type.
- A design loads its states without redrawing the page after each one, and which states load is kept:
  opening the same version again does not load them again.
- While versions are compared, the screen you are looking at is compared first, and the page updates
  once a second rather than after every state.
- The Matrix of a large design opens in less memory, and zooms and magnifies with less work.
- A design left open through many versions lets go of those it no longer shows.
- **Needs you** lists only states with an open comment or a fix to check. A screen whose approval did
  not carry is one row saying "changed since approved", not every state that changed.

## 0.48.1

- **Changed** no longer lists screens that only have more or fewer elements around the same drawing when
  the design has a rule for whatever has the focus. Kept comparisons are made again once.

## 0.48.0

- The comment box is shorter. On a design, one field names the element with its id beside it, and opens the
  list to choose another. On a screenshot, the pin alone shows the place: its position and
  **Remove pin** are gone.
- A screen can have 100 states (it was 50).
- The screens panel has **Changed** between All and Needs you: the screens and states that look
  different from the named version before, found by drawing both and kept, so it is done once. On the
  implementation side it lists the screenshots that differ from the revision before.
- While an earlier approval is still being compared, the comments panel says so and Home counts it as
  not compared yet rather than not decided.
- What Checks and Break UI find is kept by the installation and shared by everyone who sees the
  project: a version checked once shows its findings at once, in any browser, until a release changes
  the checks themselves.
  Results say which browser found them. A Viewer's own stay in their browser. The database gains one
  table (PostgreSQL schema 14, SQLite 23); results a browser kept before are found again once.
- A screen's approval carries to a later version only while the screen looks the same there: nothing it
  is made of changed, or every state, theme and size was compared and found drawn the same. Where it
  does not, the screen is not approved there, in Review, on Home and in the handoff. Before, Review
  and Home kept saying approved after a screen changed, and the handoff dropped it when only its
  files changed.
- "with nothing found so far" is said only while something is still being checked.

## 0.47.0

- A design can be a prototype: `data-go="screen"`, `"screen.state"` or `"back"` on an element goes there
  in Play, and `data-move="name"` (or `"move"` in `design.json`) moves between the screens by a motion.
  The browser's Back works.
- `flows.json` names flows. A flow's address, `/projects/<project>/design/flows/<id>`, opens its start
  in Play; on a phone it shows only the prototype. Only people who can see the project can open it.
- Saving refuses a link, motion or flow start that is not there. A design that already used `data-go`
  or `data-move` for something else is now judged by these rules.
- The handoff's `preview.html` follows links, and the outline, handoff and Inspect name them.
- The sample design has one flow: open a task and go back.

## 0.46.0

- In the left panel the highlight of the first and last row fills the space up to the panel's edge.
- Theme and Content in the left panel open their menu as the mouse rests on them, with no press.
- Inspect says how often a component is used, and where, last in its panel.
- Checks no longer reports a button as too small because it is scrolled away under a list's foot.
- An open finding says its element once; its details have the element's id to copy.

## 0.45.0

- A component can differ per use in its attributes: `data-attr-<name>` fills `aria-*`, `role`,
  `title`, `alt`, `placeholder`, `value`, `type`, `disabled`, `checked`, `selected`, `open`,
  `tabindex`, `for` or `href` from a content key, or with `prop:name` from an attribute of the use.
  Text filled this way is content: Break UI, the outline and Checks read it.
- Two uses of a component no longer point at each other's ids: `aria-labelledby`, `for` and the like
  mean the element of the same use.
- `data-mark-busy="state:loading"` sets `data-busy="true"` in the states named.
- A property or attribute that only starts with "on", such as `only-mine`, is no longer refused as an
  event handler.
- The outline lists the styling of shared stylesheets that components and lists' rows do not hold.

## 0.44.0

- Each use of a component has its own parts. An element drawn from a component is addressed by its
  use's `data-id` and its own, such as `m1/title`, so comments, findings, Break UI answers, Inspect
  and a state's `open` tell two uses apart. A `bd-use` without a `data-id` gets one on saving.
  Comments and answers stored before stay where they were: on the first use of the component.
- A comment on a screen's element stays on the component's root when the element becomes
  `<bd-use>` with the same `data-id`.
- `data-when="state:loading failed"` shows an element only in those states. Unknown state names are
  refused with file and line.
- An edit aimed at an address is refused and says which file to edit and on how many screens it is
  used; reading an element takes an address.
- A design may hold 600 files (was 300). The 4 MiB and 256 KiB limits are unchanged.

## 0.43.0

- Named motions. Write `@keyframes` once in `styles/motion.css` and use them by name in `styles/` or a
  component's `<style>`, with tokens for speeds and easings. A name nothing defines is refused with
  its file and line, and `@keyframes` in a component's `<style>` with a message that says where to put
  them. The outline and the handoff list the motions and where they are used; Inspect names a part's
  motion.
- A time or an easing that is not a token, on an element that moves, is a Token drift notice.
- With reduced motion the live page and the preview show no movement, whatever the design's CSS says.
- Compare pictures, the design beside a screenshot, a preview's page alone, Checks and Break UI now
  show the end state of a motion, as thumbnails and Matrix do.
- The sample design has two motions: its menu opening and a row marked done. It looks as before at rest.

## 0.42.0

- A `<bd-use>` may say where its component reads its content: `data="menus.screens"`. A component may
  carry its own `<style>`, applied to it alone, and offer `<bd-slot name>` places for markup that
  differs. Comments, Inspect, Break UI, handoff, outline and the version checks follow all three.
  Designs that use none of them draw as before; `data` on `<bd-use>` is no longer passed on as
  `data-prop-data`.
- The sample design's menu is a component with its own style, and it and the navigation read their
  words through `data`.

## 0.41.0

- Empty, failed, loading and missing states in Review, Compare and a design's views are one centred
  message with a way on; opening shows a moving bar, and an image that does not load has Retry.
- Focus mode keeps the bottom bar, with **Focus** pressed, in Review and on a design.
- The comment box says where the pin is as a share of the page and labels its field.
- A draft or older version says in the comments panel why it cannot be approved; unread comments can
  be retried; resolved comments say when.
- The Matrix's surround fills the window behind the bars and the filter panel, and its tools stand in
  a bar of their own.
- The Matrix counts the shots changed since the other revision, and shows no Revisions group with one
  revision. A design's Matrix with nothing to show says why and clears its filters.
- In Checks, a screen not all scanned opens in Review.
- Shorter words in the guide, variants, the Matrix and elsewhere; a fix that did not show reads
  "Fixed · check it".
- Uploads float at the bottom right of Home, and your own upload on every page. An upload you started can be cancelled while it
  is sent, and tried again when it failed.
- Home shows an opening bar, and a centred message when the server cannot be reached and there is
  nothing to show.
- The account menu is your name and its commands. Sign-in and the other pages before the app no
  longer show Docs.
- Members, service accounts, tokens and refused pages say what they are in one centred message;
  Sessions lists every signed-in browser with when it ends.

## 0.40.0

- The bar ends with **Comment**, **Inspect** and **Play**. Play is the former Run button. Inspect and
  Play are for designs; screenshots show why they are off.
- **Inspect** (`d`) shows a part's text, spacing, look, content limits, behaviour and tokens in the
  right panel, with the distance between two parts on the page.
- Comments, findings, problems in Checks and breaks name their part in words, such as "On the Mark
  done button"; the id shows on hover and a press copies it.
- A project Admin can **Pick** a variant for each screen and make the next version from the picks,
  in place of **Make next version** on one variant.
- New shortcuts `d` and `r`. If you gave another action one of these letters, your changed letters go
  back to the defaults.

## 0.39.0

- The **Directions** tab is gone. In a design's Review, **Compare** asks what with: an earlier
  version, the implementation, or the **variants** (a direction is now called a variant in the app).
  Today's design and the variants stand side by side, with the comments and findings of the one in
  focus beside them. Old links open there.
- A screen with variants says how many in the left panel.

## 0.38.0

- **Checks** is one list of problems, for a design and its implementation: screens worst first,
  each problem once with where it occurs, and the chosen one with its picture and **Open in
  Review**. The table of cells is gone.
- Check findings, Break UI, pages that do not load and missing screenshots share one list and three
  severities: Broken, Error and Warning.
- **Break all** is at the top of the list. One screen is broken from Review's Findings.

## 0.37.0

- Previous and next are at the foot of the left panel, and **Approve** at the foot of the right
  panel, with who approved, when, and **Undo**. Only the newest revision or version can be approved.
- The top bar is the same for a design and its implementation: the switch between them, the views,
  comments, findings, theme and help. What cannot be opened keeps its place and says why.
- **New** is gone: press the page, or `c`, to comment.
- Matrix has the same filters and tools for a design and its implementation; screens are chosen
  with chips instead of a jump list.
- **Compare** stays where it is and grows to the right. What changed between two revisions is said
  under the After picture.
- The bar's menu for Text at 200 %, Right to left and 320 px is gone; they are under **Content**.
- The **Viewer · read only** and **Reviewer** chips are gone.
- A screenshot has the caption a live design has, and stands where its page does.
- A size only one side has keeps its place on the other, off. Both Matrix grids have the same
  columns, names and rows; the open-comments filter and the case ids under names are gone.
- The bar shows only **Compare** until something is compared.
- Comparing two design versions says how much changed under the After page.

## 0.36.0

Menus, window sizes and messages work one way everywhere.

- One menu everywhere: a small heading, one line a row, the chosen one filled with a tick, anything
  extra on hover. Menus open below the top bar, above the bottom bar and beside the left panel, and
  stay inside the window. One menu is open at a time. Arrow keys, Home, End, typing a first letter,
  Escape and Tab work in all of them.
- In the left panel, Theme and Content are plain rows, and rows are filled from edge to edge. Theme
  is not shown when a project has only one.
- Content is one menu: the design's own contents, then under **Break UI** the four made contents and
  **Text at 200 %**, **Right to left** and **320 px**, which can now be on together.
- There is no phone layout any more: below 768 px one message says to open the app on a tablet or
  computer, with **Copy link**. Sign-in and consent work at any size. Phone designs and screenshots
  are shown as before.
- From 768 px the screens have three arrangements (wide, medium, tablet upright), chosen by their own
  width.
- Every empty, loading, not-found and failed state is one centred message with shorter words. Sign-in,
  consent, not-found and a refused upload are each one centred page.
- **Approve** is the main button until a state is approved. Compare is one control that grows into the
  ways of comparing; "Diff" is now **Difference**.
- **Create token** is at the end of the Yours / Everyone's row.
- Longer descriptions (what a role allows, version details, Break UI, Show labels) are now hover
  labels. A choice that is off says why in a few words on its row (**Owner only**).
- Giving or removing the installation Admin role now asks first and says what the person loses.

## 0.35.5

An older version of a design says that it is one.

- When a link or **See it as it was** shows an older version, a notice at the foot of Review, Matrix
  and Checks says which, with **Show the latest**. Before, only a small label did, and every screen
  opened after it stayed on the old version.
- A comment fixed after the version on view has **See the fix**, which opens the newest version at
  that comment.

## 0.35.4

**Needs you** lists only what needs you.

- In a design's Review, **Needs you** shows only the states with an open comment or a fix to check,
  under every screen that has one. It showed every state of those screens. Its number counts the
  same rows.

## 0.35.3

Commenting no longer hides what you are commenting on.

- The comment box opens beside the thing you chose instead of over it, and follows it as you scroll
  or zoom. On a narrow window it is still a sheet at the bottom.
- Comment pins sit on the corner of an element, or just above and to the right of the spot on a
  screenshot, so the words under them stay readable.

## 0.35.2

Resolved comments stay out of the way.

- Selecting a resolved comment, or opening a link to one, shows that comment and its pin only. Before,
  the pins of all resolved comments came back and stayed on every screen until "N resolved" was closed.

## 0.35.1

A large design takes much less memory in the browser.

- The pictures of screens (in a design's Matrix, on Home and in Directions) are each sent only the
  components, styles and content defaults their screen uses, and keep no extra copy of the design. In our measure with
  120 pages drawn, the tab's pages took 1.25 GB instead of 2 GB. The pictures look as before.
- The Matrix keeps 40 pages drawn after they leave the screen instead of 90 (still 30 on a narrow
  or touch-only device), and Home 5 cards instead of 10. Scrolling far back draws a page again.

## 0.35.0

Old screenshots can be cleared. **Database migration to schema 22 (PostgreSQL 13): back up first.**

- **Which screenshots are kept** is set on Installation's General page by the Owner and
  installation Admins: the newest 20 versions of each project, or all. **A new installation keeps
  the newest 20; an upgraded one keeps all until an Admin changes it.** With the newest 20, older
  versions lose their pictures, except those an unresolved comment or an approval that counts
  refers to; the version, its comments and decisions stay. Clearing is for good, and turning it on
  says first how many versions and how much space, and asks.
- Installation's General page shows what screenshots use, and under **Sessions** this browser,
  then the account's other browsers, each with **Sign out**, and **Sign out everywhere**.
- A version whose pictures were cleared takes no new comment or approval: `review.json` answers
  409 `pictures_cleared`. Resolving what is there and withdrawing an approval still work.
- A backup that runs while old screenshots are cleared, or a project is removed, no longer fails.
- `GET` and `PUT /api/v1/installation/screenshots`; revisions, revision lists and comparisons say
  `cleared`; audit rows `screenshots_setting_changed` and `screenshots_cleared`.

## 0.34.2

- A tab left open over an upgrade notices it when it is shown again, or when an answer no longer
  fits: with nothing typed it reloads itself, once; otherwise it says "Beetle Design was updated"
  with a **Reload** button and keeps what you typed. This starts with the upgrade after this one.
- Home says what is wrong with an answer it cannot read, instead of "Beetle Design is not
  answering".
- **Width** and **1:1** on a design no longer change the background around the page.
- On a phone, a design's page and a screenshot keep their size under an open sheet.

## 0.34.1

- Saving a design or direction edit is much faster with blobs in a bucket: only changed files are
  stored, several at a time. Reading a design's files, pushing and importing a bundle, and removing
  a project also reach storage several files at a time.

## 0.34.0

Organisations, and joining without an invite. **Database migration to schema 21 (PostgreSQL 12): back up first.**

- **Organisations.** Projects belong to an organisation, and Admin, Reviewer and Viewer are given on
  a whole organisation or on chosen projects. Organisations can be created, renamed and, when
  empty, deleted. Home shows one organisation at a time, and each organisation has a page for its
  people and settings. A project can be moved to another organisation after saying who gains,
  changes and loses access, which drops the roles given on it alone. Only the Owner moves a project
  on which someone else is Admin by a role on it alone.
- **Joining needs no invite.** Anyone your sign-in provider lets through is added with no access,
  sees **No access yet**, and is given a role in **Members** or on an organisation's page. Invites
  and domain access rules are gone, with their API (`/access-rules`, `DELETE /members/{id}`) and the
  `every` field of the session answer.
- **If anyone can register with your sign-in provider** (Google or GitHub with no restriction, or
  open self-registration), every person it lets in now appears in **Members** with no access. Expect
  rows for strangers; restrict who the provider lets in, or block them.
- **Upgrading**: every project moves into "My organisation" (rename it) and everyone keeps at most
  the access they had. Someone who had every project except some now holds chosen projects, and
  no longer gets new ones by itself. Unused invites are dropped. Service accounts reach the first
  organisation only. Anyone left with no role has their tokens revoked. **Back up the database
  first**: going back to an older release needs that backup, because an older release cannot open the
  upgraded database.
- **Add project** stands in the middle of the window, and gives the command for Claude Code or
  Codex.
- `beetle-design organisations`, `--organisation` on `push` and `design create`, and the
  `list_organisations` MCP tool.

## 0.33.2

The app matches its approved design more closely, on tablets and phones above all. No database migration.

- Matrix is readable on tablets and phones: names above their pictures, a line per theme, no sideways scrolling at Fit,
  and column names wrap instead of being cut.
- The Matrix counts are no longer cut off between 900 and 1239 px, and a removed capture does not count its case twice.
- Compare's region numbers no longer overlap each other or cover the change, and stay inside the picture.
- The guide no longer closes the panel, resizes the picture or dims the bars.
- On a 390 px phone, Run is in the bottom bar without scrolling. Directions has its screen pager and a compact bottom
  bar there, and the design's board is larger.
- Break UI marks what it lists. Opening a finding at any size it lists shows a value seen to break at that size, and
  after a run **Worst case** holds what broke at each size. A line says how many of the listed findings are marked.
- Checks report text or a control over another when a small negative margin is not what put it there.
- The head of the comments panel no longer runs into the list below it at 200 % text.
- Break UI also looks at a size between the narrowest and widest, such as tablet. Its marks stay on the page when the
  side panel is closed.
- A link to a finding no longer changes the size when the finding shows at the one you are on.
- Checks no longer call a field "not tried" when the screen shows it only with content in it, and What held up is
  shorter and plainer.
- A suggested fix uses the design's classes where they pick out the part.
- An approved screen's states read approved in the side panel and Matrix; a state that does not load no longer does.
- The design's Matrix shows how many findings each state has where this browser has already checked it.
- Previous and Next are named for states, and the dock pin is now "Pin the bar".
- Hand off says "Changed since approval" for an approved screen that changed later, instead of "Not decided".
- Smaller repairs: Matrix column names on a phone, "See it as it was" at the right of its comment, a comment pin no
  longer under a change's number, and a tablet's Directions column actions on one row.
- Directions has the design's version menu; an older version opens the design's Matrix at it.
- The "Design · live" badge is a neutral word beside its green dot, and a few lines of Checks and Hand off read as
  drawn.

## 0.33.1

Break UI finds more and shows it on the page. No database migration.

- Checks no longer say that letters are cut in a part that is drawn smaller than its real size.
- Break UI marks on the page every finding that shows in the view drawn, not only the open one, with the
  open one larger. A finding that does not show there is not marked.
- Break UI finds a word broken in the middle because its box is too narrow.
- Break UI says what you see, such as "“999” does not fit its round badge and breaks over three lines".

## 0.33.0

Break UI, and an app closer to its approved design. No database migration.

- **Break UI** replaces Try content. Every live screen has Worst case, Empty, One and Many content and can be looked
  at 320 px wide, with text at 200 % and right to left. **Break it** fills every field at once with worst-case content
  made from the content schema and lists what breaks as Broken, Ugly and Fragile, numbered on the page, with how long
  a value still fits, the cause and a CSS fix that was tried. Answers given in Try content keep holding. Old `?try=`
  links open the screen as designed. The idea and most of the values are Emil Kowalski's break-ui skill (MIT).
- Compare with design and Compare versions use Review's one bottom bar and top bar. What a
  comparison found is a chip at the end of the bar, previous and next keep comparing, and Compare
  with design has Alone too.
- Break UI and Checks remember their results in the browser, for each screen, so a new version checks again only the
  screens that changed.
- Revisions are named v1, v2, … The version in the path lists them with their commit, the design
  version each was built from and its date, opens an older one and compares the last two. The
  revision list in the API says the design version of each revision (`design`).
- Screens follow the approved design more closely: comparing closes the comments panel and stacks
  Before above After below a desktop, Compare with design stacks on a tablet, the design's Matrix
  fills the width and has Crop, Whole and a magnifier, the phone's review bar spans the width, and
  comment, version and handoff lines are shorter.
- Approving says so on its button instead of in a message, example projects are no longer counted
  under Needs you, Changes requested and Approved, and the directions dialog says which direction
  becomes the next version.
- A design can say what a content field is with `x-kind` in `content.schema.json`; an unknown
  kind is refused when the design is saved.
- `design.json` takes `rtl: true` for a design that supports right-to-left languages.
- Checking a design is faster, with the same findings: a page's styles, components, tokens and
  schema are sent to it once for a design version, only the text that changed is redrawn where nothing else
  differs, and the checks measure each element once.
- A list in a design can draw 1,000 rows (it was 500).
- Hand off has **Notes for the builder**: what the product's own code must handle for the content on the screens
  handed off (initials, one and many, number, money and date formats, missing values). The .zip says them in its
  README and in `handoff.json` (`notes`, optional).
- The agent skill and the guides say how to describe content for Break UI (`x-kind`, real limits, `required`, `rtl`)
  and what the builder's notes mean. The guide on checks describes Break UI.
- Checks also report letters cut at the top or bottom (under Clipping), and wait for a page's fonts before measuring,
  so the same page gives the same sizes from run to run.

## 0.32.0

The review rules and the look of design v7. No database migration.

- Request changes is gone: a comment asks for changes. Approve asks first when comments are open. Writing a `changes`
  decision is refused; stored ones are still read and count for nothing.
- A screen or case has one status everywhere: approved (until a person comments or reopens a comment), changes
  requested, fixed (check it) or not decided. An agent's comment does not change it.
- Edit, delete and resolve your own comments while they are open, on designs and on screenshots. A deletion is in the
  audit log without the words. An Admin can also resolve anyone's.
- Marking a design comment fixed can say where the answer is now, and the review lists comments whose screen or element
  is gone.
- A new look on every screen: fewer type sizes, one way of showing what is selected, one filled button in a view,
  and Approve is outlined until you have pressed it.
- A project's top bar is now the path and one pill. The bar at the bottom keeps one order on every review screen.
- Long dialogs, Hand off among them, have an ordinary height: only the list in them scrolls.
- **Try all screens**: one button tries the content of every screen, two screens at once, with each screen's progress,
  and lists what breaks, worst first. Results are kept in your browser until the design changes. Checks' own
  pass draws two pages at once too.
- A pinch or Ctrl/⌘ + wheel now zooms only the boards on every screen that has them (Review, Compare, Compare with
  design, Directions, Matrix), from 10 to 800 %, around the pointer. The browser page stays still. The docks have Fit,
  Width and 1:1, and `+`, `-`, `0` and Shift+`0` work there as over screenshots.
- A design's Review has one panel at the left: Theme and Content, then every screen with its states, what each one's
  status is and how many comments are open, with All and Needs you. Comments on a screen that is gone are behind a
  line at its foot, with a picture of how the screen was. Directions use the same panel.
- Previous and next in a design's Review go through every state of every screen. Comments and Findings share the right
  panel as two tabs, under the design on a tablet. The bar has Surrounds, Focus and Pin, as screenshot Review does,
  and the guide and `?` work on design screens.
- The design's Matrix has its filters in a panel at the left and its zoom above the grid.
- **Use this direction** is now called **Make next version**.
- A design's version menu lists its versions, then Compare and Hand off.
- Home is a grid of project cards with search and the chips All, Needs you, Changes requested, Approved and Examples.
  Examples are cards marked Example. A design's card counts its screens' review.
- **Add project** offers three ways: with your agent, the command line, and a .zip. An installation with no project
  shows one message and that button.
- `GET /api/v1/projects` adds `design` (a design's review counts), `latest.number` and `fixedComments`.
- Audit's filters are one row, with **Clear filters** only when one is set. Members and Audit rows fit a phone.
- Resolved comments have no pins. They fold at the end of the list behind "N resolved"; opening it shows their pins.
- **Checks** replaces the Findings and Coverage screens on both sides: one table of states by theme and size, totals
  that filter, and a cell that opens its findings under its row. Old links lead to it.
- Review of screenshots has a side panel with the theme, every screen and state, and what needs you. It replaces the
  All cases list and case details. Previous and next step through the states in its order.
- Comments and findings are two tabs of one right panel, under the screenshot on a tablet. An approval can be undone. Comments on screenshots, screens
  or states that are gone are listed with how they looked, and can still be resolved or reopened.
- The bottom bar of a direction's Review, or of a design with one named version, no longer draws two lines where Compare
  would be.
- The screenshot Matrix on a tablet in portrait gives its counts a second row instead of cutting them.
- Checks no longer fills the browser console with refused inline styles when a design's templates have them.

## 0.31.0

The screens for directions. No database migration.

- A design has a new **Directions** tab: today's design and each open direction side by side, live, on the same screen,
  state, theme and size. On a tablet you see two at a time, on a phone one.
- Comment on a direction from its column, or open it in Review, where states it changed are marked.
- A project Admin can **Use this direction**, which makes it the design's next version and closes the others, and can
  close or remove directions. If the same file changed in the design and the direction, nothing changes and you get a
  sentence to give your agent.
- Fixed: a direction listed almost every screen as different when it had changed one. A screen is now listed only when
  something it uses changed. Directions made before the upgrade are corrected too.
- On a tablet or small desktop window a design's tabs sit on their own row, so the project's name stays readable.

## 0.30.0

Directions: two, three or four alternatives to a design, kept apart from it until one is chosen. This release holds them
and lets agents make them; the screens to compare, comment on and choose them come in the next one. One database
migration: back up first. Going back to an older release afterwards needs that backup, because an older release refuses
the newer database, and whatever was done after the upgrade is not in it.

- Ask an agent to "show me three directions for Home". It starts each as a direction with a name and a sentence saying what
  is different, and edits it. The design does not change. At most 4 are open at once.
- A direction keeps only the files it changes over the version it started from, and can be read, searched and edited like
  the design: over the API and MCP with `direction`, and in the command with `--direction`.
- New MCP tools `list_directions`, `read_direction`, `start_direction` and `close_direction`, new commands `directions` and
  `direction show|start|close`, and the agent skill says how to use them. Download the skill again if you use it.
- A project Admin can make a direction the design's next version, or remove a closed one. Both need a signed-in browser,
  not a token, and there is no screen for them yet. Choosing keeps the design's later changes when they are in other
  files; if the same file changed on both sides it is refused and names the files.
- Comments can be made on a direction through the API and MCP. They never appear among the design's comments, and a
  direction has no approvals or handoff.
- Removing a direction is recorded in the audit list.
- The `pairs` table, unused since 0.29.3, is removed by the migration.

## 0.29.4

Dependency updates only. No database migration.

- A newer build of the Node 24 base image, and minor or patch updates of ten npm packages, among them Fastify, the S3 client,
  React Router and Vite.

## 0.29.3

A lighter browser tab, and screenshots that pair with their design by id only. No database migration.

- A tab left hidden for 5 minutes frees the Matrix cells that are off screen. They are drawn again when you scroll to them.
- Home draws only the design projects on or near the screen, and the hidden page that runs the checks closes when there is
  nothing left to check.
- Matrix and Home thumbnails no longer animate, which saves power. Review and Compare still do.
- Screenshots pair with design states by id only: the same id always means the same comparison. Pairing by hand is
  removed, with `PUT` and `DELETE /api/v1/projects/{p}/pairs/{kind}/{implementation}` and `pairs` in the answer of
  `GET …/sides`. Corrections saved earlier no longer apply.
- A screenshot that matches no state is "Not in the design" and says its id: name it `screen.state`, with the design's
  skin and viewport ids, and upload again.
- In Compare with design, the state menu only moves between states.
- Fixed: a direct link to a state with no screenshot draws the design at the size nearest your window and in your theme.
- Fixed: on a phone, the captions in Compare keep to one line each and the lower page can be scrolled clear of the
  toolbar.

## 0.29.2

A faster Matrix, and Compare with design that follows the state you choose. No database migration.

- The design Matrix draws sooner: the browser keeps the frame page, so a new cell asks the server nothing for it. Cells stay
  drawn after you scroll away (up to 90, or 30 on a narrow or touch-only device) and are drawn just before they come
  into view.
- The screenshot Matrix loads rows further ahead and keeps the thumbnails it has shown. The server reads an image from storage in
  one request.
- Fixed: in Compare with design, choosing a state in the design's menu opens it on both sides. Before, it saved that
  state as the screenshot's pair without saying so. An Admin corrects a pair with "Change what this screenshot is paired
  with…" at the end of the menu, and undoes it with "Pair by id again".
- Compare with design has Previous and Next (`k` and `j`, or the arrow keys). A state with no
  screenshot keeps its design on view, with "Not implemented yet" or "Not captured" where the screenshot would be.
- Try content no longer says "No space is left beside it" about something in another layer: a fixed bar the page scrolls under,
  the page behind an open dialog, or what a drawer covers.
- **Upgrading:** frame pages are now `/frame/index.<hash>.html` and `/frame/check.<hash>.html`. An installation with its
  own Nginx configuration must update that location (see `web/container/nginx.conf`). Reload tabs that were open.

## 0.29.1

The command from Homebrew, and a faster Home. No database migration.

- `brew install beetlestance/tap/beetle-design` installs the `beetle-design` command with the Node it needs. Name your
  installation once: `beetle-design login https://design.example.com`. Each release carries the file as
  `beetle-design.mjs`.
- `beetle-design update` leaves a command that Homebrew installed to `brew upgrade`, and follows a link to the file it
  replaces.
- The command no longer fails when what reads its output, such as `head`, stops early.
- Home and Coverage find out much sooner which of a design's combinations load: they are drawn in one hidden frame instead of
  a new one each.

## 0.29.0

The `beetle-design` command. No database migration.

- One file for Node 22 or later, downloaded from your own installation (`GET /api/v1/cli`), with a command for every
  API operation a token may use. An operation only a signed-in browser may use names the page that does it.
- `login` signs in through the browser, as MCP clients do, and keeps the token in your home folder. It is an ordinary
  token with the permissions you tick. CI sets `BEETLE_DESIGN_TOKEN`.
- `push` sends screenshots from a .zip or a bundle folder and waits until they are published. `design create`,
  `design pull`, `design put` and `design cat` move a design's files to and from disk byte for byte, so an agent need
  not write out images or fonts.
- The agent skill uses it for files. Download the skill again to get it. There is a
  [guide](https://www.beetlestance.com/design/docs/guides/command-line/).

## 0.28.0

See and build a handoff without a sign-in (D6, step 4). No database migration.

- The .zip of a handed off version now holds `preview.html`: every included screen live in one file, in each state, skin, viewport
  and content. It opens from disk in any browser, asks for nothing over the network, and says why a screen is not
  approved or does not load.
- One address in it shows a page alone for a screenshot, so an agent can compare what it builds with the design.
  `handoff.json` has the pattern (`preview`).
- The agent skill says how to build from a handoff, and there is a [guide](https://www.beetlestance.com/design/docs/guides/build-from-handoff/). Download the
  skill again to get it.

## 0.27.0

Hand off an approved version (D6, step 3). Database migration: SQLite schema 19, PostgreSQL schema 10 (applied at
startup).

- **Hand off** under a named version of a design shows which screens are approved, changed since they were
  approved, or not approved, and downloads a .zip to build from: a README, `handoff.json`, the tokens as CSS, and the
  version's markup, styles, states, content schema and fixtures. Open comments and known limits go with it, without
  names. Screens that are not approved are left out unless asked for, and then marked.
- An agent reads the same with the MCP tool `read_handoff`. Over HTTP: `GET …/design/versions/{v}/handoff`,
  `…/handoff/files?path=` and `…/handoff.zip`.
- Review says when a screen has changed since it was approved, and in which files.
- An upload or import into a design's project can name the version it was built from (`design=v3`). **Compare with
  design** then uses that version and says when a newer one was approved since.
- On a phone, the "⋯" menu is no longer covered by the open Comments sheet.

## 0.26.0

The browser is named beside what it found. No database migration.

- A live design is drawn by the reader's own browser, and another browser or system can lay it out
  differently, fonts most of all. Checks, Findings, Coverage and Try content now say which one was used,
  such as "Checked in Chrome 142 on macOS".
- A comment on a design and a sorted break keep the browser and system they were seen in, so two people can
  tell why their results differ. Review and the Sorted list show it; `GET …/design/review` and the MCP
  tool `read_review` answer it (`look.browser`, `browser`). Earlier ones have none.

## 0.25.0

Sort what breaks (D4, step 3). Database migration: SQLite schema 18, PostgreSQL schema 9 (applied at
startup).

- A content value that breaks a live design is sorted once, under it in Review: **Bug** adds a comment
  pinned to what broke, written for you to change; **Expected** and **Can't happen** leave it out, and
  Can't happen names the schema limit that would rule it out. Then the next one is shown.
- Findings lists what was **Sorted**, by whom and when, with **Undo**. A break is listed again when a
  smaller value breaks the page, when its field's schema changes, or when a bug's comment is resolved and
  it still breaks.
- Reviewers, Admins and the Owner sort; Viewers read. `POST /projects/{p}/design/sorted`,
  `DELETE /projects/{p}/design/sorted/{id}`; `GET …/design/review` and the MCP tool `read_review` answer
  `sorted` too.

## 0.24.0

Break a design with content (D4, step 2). No database migration.

- **Try content** on a live design's screen, in Findings and in Review's Checks panel: gives one field
  at a time what its schema allows (nothing, one letter, the longest text, one unbroken word, other
  scripts, no rows, many rows) and finds the smallest value that breaks the page, at the narrowest and
  the widest viewport. It runs in the browser, only when started, and can be stopped.
- What breaks is listed by field, what goes wrong first above. Choosing one shows that value on the
  live page, with the element that changed, what broke and what it touches marked, and a switch between
  the size that fits and those that do not. The value is in the link.
- One more thing the **Clipping** check finds: text that spills out of its own button, card or field.
- A page that scrolls sideways because of one long word names the element with that word, not the page.

## 0.23.0

What looks different between two versions of a design (D3, step 4). No database migration.

- Compare of a design's versions has a second list, **Looks different**: what the two pages on view
  draw differently (size, place, colours, border, text), measured in the browser for the state, skin
  and viewport on screen. The list of edited elements, tokens and files is now **Changed in the files**.
- Two more checks on live designs: **Clipping** (text cut off without an ellipsis) and **Overlap**
  (text or a control lying over another by accident), in Review, Findings and Coverage.

## 0.22.0

A design and what was built from it, in one project (D3, step 3). Database migration: SQLite schema
17, PostgreSQL schema 8 (applied at startup).

- A project can hold a live design and uploaded screenshots of its implementation. A
  **Design | Implementation** toggle in Review, Matrix, Findings and Coverage keeps the place: the same
  screen, state, skin and viewport. Each view names what one side lacks: not implemented, not
  captured, not in the design. Projects with one side look as before.
- **Compare with design** in the implementation's Review: the live page and the screenshot beside each
  other, with a swipe line or with opacity, against the version approved for the screen or the newest
  named one. There is no automatic verdict.
- Cases pair with the design's states by id (`screen.state`), skins and viewports by theirs. An Admin
  of the project can correct a pair, kept for later uploads (`GET /projects/{p}/sides`,
  `PUT` and `DELETE /projects/{p}/pairs/{kind}/{id}`).
- Agents and scripts can create a design: `POST /projects/{p}/design` and the MCP tool `create_design`,
  in a new project or beside a project's screenshots. MCP request bodies may be 1 MiB.
- Screenshot Review has a **Findings** panel (`h`) that lists the shot's findings.
- **Changed**: the view keys of screenshot projects are now those of designs: `3` is Findings and `4`
  is Coverage.

## 0.21.0

Checks on live designs (D3, step 2). No database migration (schema 16).

- Review of a design has a **Checks** panel (`h`) beside Comments: what the browser found on the
  page on view, each finding outlined on its element. It checks accessibility (axe-core, WCAG 2.2 A
  and AA, contrast included), text such as `NaN` or `undefined`, status tones, values no token
  gives, and pages that scroll sideways.
- New **Findings** view of a design: every finding of the version, worst first, with the profiles,
  skins and viewports it was seen in. **Coverage** counts what was found in each combination. The
  view keys are `1` Review, `2` Matrix, `3` Findings, `4` Coverage.
- Checks run in the reader's own browser, in the same sandbox as the design; results stay in the
  page and nothing is sent to the server. They never hold back naming or approving a version.
- `data-tone="<name>"` marks an element that shows a status, so its colours are held to the tokens
  `color.<name>`; the agent skill explains it.
- A deployment with its own Nginx configuration must serve `/frame/check.html` as it serves
  `/frame/index.html`, with the snippet `frame-headers.conf`.
- The sample design's menu can be reached with the keyboard.

## 0.20.1

No database migration (schema 16).

- `BEETLE_DESIGN_MCP_ORIGIN`: the address MCP clients use, when it is not `BEETLE_DESIGN_ORIGIN`
  (for example a private network name without the sign-in proxy). Everything a program calls is
  on it: the sign-in metadata, issuer, registration, token exchange and `/mcp`. Sign-in and the
  consent screen stay on `BEETLE_DESIGN_ORIGIN`. Both come from configuration, never from a
  request's `Host` (decision 028). Unset, nothing changes.
- "Connect an agent", the agent skill and token examples show the MCP address.

## 0.20.0

Agents step 2: MCP sign-in. Database migration: SQLite schema 16, PostgreSQL schema 7 (applied at
startup).

- An MCP client such as Claude Code connects with only the address `https://<host>/mcp`: it finds
  the sign-in through the standard metadata (`/.well-known/oauth-protected-resource`,
  `/.well-known/oauth-authorization-server`), registers itself, and opens the browser. The person
  signs in and approves on a consent screen that names the app (unverified), where it returns
  to, the permissions (never more than their role) and the lifetime.
- Approval gives the app an ordinary personal access token for 30 days, listed in Tokens as
  "app · MCP" and revoked like any token. There are no refresh tokens: after 30 days the person
  approves again.
- OAuth 2.1 with PKCE (S256 only), one-time codes for 60 seconds (a reused code revokes the token),
  exact return addresses (any port on the local machine, per RFC 8252), open registration that
  grants nothing until a person approves, capped per address and per app.
- When the token would go to a website rather than the local machine, the consent screen shows
  that site with a warning and ticks only Read.
- Audit adds app registered, consent given or refused, and tokens issued by MCP sign-in.
- The bundled web server forwards `/oauth/` and `/.well-known/oauth-*`. An installation behind a
  sign-in proxy must let `/mcp`, `/oauth/*` and `/.well-known/oauth-*` through.

## 0.19.0

Agents step 1: an MCP server and the agent skill. No database migration (schema 15).

- MCP server at `/mcp` (Streamable HTTP, stateless) for agents such as Claude Code. An agent
  connects with a personal access token or a service account in `Authorization: Bearer`. Each
  tool is one request of the public API, so the token's permissions, its person's role, validation
  and audit apply unchanged; an agent sees only the tools it may use. Read, edit designs (batches,
  naming, screen locks), and comment and decide; uploads stay on the HTTP API.
- `GET /api/v1/agent-skill` downloads a skill (`SKILL.md`) describing how to connect, the editing
  operations with examples, and the upload command.
- "Connect an agent" in Installation, General and on everyone's Tokens page: the MCP address, a
  `claude mcp add` example (it saves the token in the agent's configuration, so use a narrow
  token with a short expiry) and the skill download.
- The bundled web server forwards `/mcp` to the backend. An installation behind a sign-in proxy
  must let `/mcp` through, as it does `/api/v1` for tokens.

## 0.18.0

Access step 4: service accounts. Database migration: SQLite schema 15, PostgreSQL schema 6
(applied at startup). Off unless `BEETLE_DESIGN_OIDC_API_AUDIENCE` is set.

- Machines sign in with the provider's client credentials; Beetle Design stores no secret for
  them. Their access token is checked against the configured issuer's keys: asymmetric signature,
  issuer, the API audience, expiry with 30 seconds of skew, and no `nonce` or `at_hash`.
- An installation Admin registers a machine by issuer and subject (and optionally its client id)
  in Installation, Service accounts, with permissions read, upload and edit designs on every
  project. A service account never comments or decides, has no role, cannot create a project, and
  never reaches members, tokens, settings or audit. Disable, edit or delete it at any time.
- A verified machine that is not registered gets 403 and is listed as seen, ready to register.
  Where the provider gives each client its own subject for a person, a person's API token can
  appear there too: register only subjects you recognise as your machine clients.
- Design edits by a service account show as "name (service account)". Audit adds service
  accounts created, changed, disabled and deleted, first use of a day from an address, and
  refused uses.

## 0.17.1

No database migration (schema 14).

- Only the Owner revokes the Owner's tokens, including the migrated Push token. Admins still see
  them in Installation, Tokens, marked "Owner only"; the API answers 403 `owner_token`. Each token
  in `GET /api/v1/tokens` lists `revocable`.

## 0.17.0

Access step 3: personal access tokens. Database migration: SQLite schema 14, PostgreSQL schema 5
(applied at startup). The push token becomes an ordinary token; agents using it keep working.

- One kind of token for people, scripts and agents: a name, permissions (read; comment and
  decide; upload; edit designs), every project, and an expiry of 90 days by default and 365 at
  most. The secret is shown once; only its hash and last four characters are kept.
- A token acts as its person within that person's current role: a Reviewer's token cannot upload
  or edit, and a token never reaches members, rules, tokens, settings or audit. Comments and
  decisions made with a token show its name and its person.
- Removing or blocking a person revokes their tokens at once. Installation Admins see and revoke
  every token in Installation, Tokens; everyone manages their own from the account menu.
- The push token is migrated to a token named "Push token", owned by the Owner, with the same
  secret, all four permissions, and an expiry 365 days after the upgrade. `GET` and
  `PUT /api/v1/push-token` are removed; create a token with `POST /api/v1/tokens` instead.
  Comment and decide is new for this secret: an agent holding it may now resolve comments and
  approve screens. Revoke it and create a narrower token if that is not wanted.
- Audit adds token created, revoked, expired, first use of a day from an address, and refused use.

## 0.16.0

Access step 2: members, roles and audit. Database migration: SQLite schema 13, PostgreSQL schema
4 (applied at startup). Everyone the Viewers list allowed becomes a Viewer on every project.

- Roles on the installation or on a project: Owner, Admin, Reviewer and Viewer. Reviewers
  comment, resolve, reopen and decide; they never upload or edit designs. Viewers read and export.
  Only the Owner gives, changes or removes Admin.
- Access rules replace the Viewers list: invite an email or allow a domain with a role on every
  project or on chosen ones. Removing or blocking someone ends their sessions at once.
- Installation has General, Members and Audit tabs. Audit lists sign-ins and access changes for
  180 days (`BEETLE_DESIGN_AUDIT_DAYS`, 30 to 730). A refused sign-in is counted, and its email is
  never stored or shown.
- Every route declares its permission; a refused role answers 403 `forbidden_role`, and a
  project the caller has no role on answers 404 and is missing from the list.
- API: `/api/v1/members`, `/api/v1/access-rules`, `/api/v1/audit` and project members replace the
  viewer routes. The push token works as before.
- Not yet: a project Admin who is not an installation Admin manages that project's people
  through the API only. Personal tokens and service accounts come in the next releases.

## 0.15.0

Designs, phase D2 step 4: comments, decisions and comparison. Database migration: SQLite schema
12, PostgreSQL schema 3 (two new tables, applied at startup).

- Comments pin to an element of the live page (`data-id` and the file it comes from, a
  component's included) and an offset inside it, so a pin follows its element across skins,
  viewports and content profiles. Press the page in Place pins mode, or pick an element in the
  composer. The Comments panel lists the screen's comments; an agent marks one fixed with a note
  and the version that fixed it (push token); the reviewer resolves or reopens it.
- Decisions per screen on named versions only: Approve, or Request changes with a comment. On a
  draft both are off and say why.
- Compare: two versions side by side, with what changed (elements and files) in a rail;
  selecting a change outlines it in both pages.
- API: `GET …/design/review`, `POST …/design/comments`, `…/comments/{id}/fix|resolve|reopen`,
  `PUT`/`DELETE …/design/decisions/{screen}` (decision 014 now names `review.json` the format
  for screenshot projects only).
- The sample design gives every element an id, so an agent's first edit no longer shows
  elements as added in Compare. A release whose sample differs adds it as the next named version
  while the installation's own version is the newest.

## 0.14.0

Designs, phase D2 step 3: agents edit a design through the API. No database migration (schema 11).

- Read small: `GET …/design/outline` (screens, states, elements by id, components, classes,
  tokens, content keys), `/elements` (one element's markup), `/search`, and
  `/versions/{v}/changes` (files and elements a version changed).
- Edit by operation: `POST …/design/operations` applies `setToken`, `setAttribute`, `insert`,
  `move`, `remove`, `replace`, `setJson`, `setFixture`, `writeFile` and `deleteFile` in order,
  all or none, against the head as base, and stores one checkpoint. Refusals change nothing and
  name each problem. Elements without a `data-id` get one; inserted elements' ids are answered.
- `POST …/design/versions` names the head checkpoint as the next `vN`.
- Screen locks (45 s, renewed by `PUT …/design/locks/{screen}`): an edit to a screen takes its
  lock and is refused while another agent holds it. Review's dock shows who is editing.
- The push token, or an owner session with CSRF, may edit; Viewers read. `error-response` gains
  `problems`.
- Design checks are stricter for every version: markup must be well shaped (end tags, no
  misnesting, at most 200 deep), and handlers, frames and script URLs are also found on the
  parsed elements, so a handler split across lines or an entity-encoded `javascript:` is refused.

## 0.13.1

Designs draw behind a sign-in proxy. No database migration (schema 11).

- Designs: the frame a design is drawn in now holds its runtime inline and requests nothing.
  Before, its script was a separate file; the frame's opaque origin sends no cookie, so an
  installation behind a sign-in proxy got the request refused and every frame stayed empty
  ("The runtime did not answer"). The frame's policy admits only that script, by its hash, from
  the new Nginx snippet `frame-headers.conf`, written by the web build; a deployment with its own
  Nginx config includes it in `location = /frame/index.html`. `/assets/` no longer sends
  `Access-Control-Allow-Origin`.

## 0.13.0

Designs, phase D2 step 2: a design lives in Beetle Design as plain HTML and CSS and is reviewed
live. Database migration: SQLite schema 11, PostgreSQL step 2.

- Designs: a project can be a design, HTML and CSS files with internal versions
  ([designs](docs/system/designs.md)). Files are checked as a whole before they are stored: only
  known paths, tokens for every colour, no scripts or handlers in markup, and references that
  agree. Versions are never exported. Projects now carry `kind`.
- The installation ships the Mossy app as the sample design `_design` (off with
  `BEETLE_DESIGN_SAMPLE=off`); a later release's changed sample files become its next named
  version while nobody else has added one.
- New read routes: `GET /api/v1/projects/{p}/design` and `/design/versions/{v}/files`, for the
  owner and Viewers.
- Web: a design opens on its Matrix (screens and their states across skins and viewports, live,
  only the cells on screen), Review of one screen (its states, skin, viewport and content
  profile, version picker, and **Run**, where `data-opens` triggers move between the screen's
  states), and Coverage (screen x state x claimed profile, loaded in the browser, failures with
  the reason). Pages are drawn in a sandboxed frame (`/frame/index.html`) whose policy allows the
  runtime and nothing else; `/assets/` now answers cross-origin reads, which that frame needs.
  The view follows a new head within about two seconds.
- Migration: a `kind` column on projects and two version tables; the SQLite-to-PostgreSQL
  import copies them.

## 0.12.2

Comment pins can be clicked. No database migration (schema 10).

- Review: clicking a comment's pin on the screenshot opens the comments panel on that comment and
  the pin pulses once; before, pins could not be clicked and the only way to read a comment was to
  open the panel and find it. Pins are buttons ("Show comment N") and take keyboard focus.

## 0.12.1

Export comments fits short windows, Show labels in the narrow menu, the Guide on narrow screens,
and dependency updates. No database migration (schema 10).

- Export comments: on a short window (640 × 400) the sheet starts near the top and its note and
  foot are tighter, so the scrolling body keeps most of the height and the foot no longer sits over
  the format choices; at 520 px and under the comment count has its own line above the buttons.
- Narrow layout: the "⋯" menu has the **Show labels** switch, the same setting as in the Help menu.
- Guide: at 760 px and under, the screens step points at the "⋯" button ("Screens are in this
  menu") instead of the hidden screens pill.
- Design reference: screenshots of the Playwright import dialog checking and refused-check states,
  of Export comments on a short and a narrow window, and of the narrow guide step and menu.

## 0.12.0

A narrow layout for phones and 200 % zoom, 3:1 text field borders, a page when sign-in is
unavailable, and a sweep of unused stored files. No database migration (schema 10).

- Sign-in: when the session store (Redis) does not answer, a browser opening the sign-in route is
  sent to a **Sign-in is unavailable** page with Try again and the error code and local time,
  instead of raw JSON. API clients keep the JSON 503 `state_unavailable`. No database migration.
- Text fields (Viewers, import, Matrix search, comment box, copied link) have a boundary of at least 3:1
  against their surroundings in both themes (WCAG 1.4.11), a darker one on hover and a 1.5 px ink ring
  on focus. The comment box now fills with the popover colour.
- Narrow layout for Review, Matrix, Coverage, Findings and Home at 760 px and under (200 % zoom,
  phones, 320 px reflow). The top row is one bar, home / case, with a "⋯" menu holding the
  project and revision, Compare with, the four screens, the theme, the Guide and Keyboard
  shortcuts. The review loop keeps its own pill (its own row at 560 px and under). The dock
  scrolls inside its pill, faded at the cut edge. Comments and the comment box open as a
  full-width bottom sheet that never covers the review loop. At 560 px and under Review starts
  on one image (a saved choice still wins). Matrix puts each case's name on its own line above
  its row, with the columns side by side and scrolling together. At 480 px and under Home shows
  the wordmark and account as their marks and Add project across the width. Wide windows are
  unchanged.
- Storage: a daily sweep deletes stored files nothing uses once they are older than
  `BEETLE_DESIGN_BLOB_RETENTION_DAYS` (default 7, a whole number of 1 or more; any other value
  stops startup). It removes blob and image records nothing names with their files, files left
  without a record by a crash, and the staging of uploads that are not open. Revisions are never
  deleted. It runs 30 seconds after start and every 24 hours, and logs one `unused_files_sweep`
  line with counts and bytes. No database migration (schema 10).
- S3-compatible storage now needs `s3:ListBucket` on the prefix for the sweep; without it the
  backend still starts and each sweep logs an error.

## 0.11.0

An Examples section for the sample, accessibility fixes in Review, backup and restore tools,
and upgrades in one transaction. No database migration (schema 10).

- Home: the sample moves to its own **Examples** section below Projects, and its project id is
  now `_sample`. A bookmarked or copied `/projects/sample/...` link answers "Nothing to review"
  and links to the same place under `/projects/_sample/...`; the API keeps no alias. Ids that
  start with `_` belong to the installation: read, review and removal routes accept them, but no
  push or import can name one, so a push to `sample` makes an ordinary project of yours and the
  next start no longer adds the sample to it. At its first start this release moves a sample
  installed as `sample` to `_sample` once (its review goes with it); a `sample` project that also
  holds your own pushes stays yours with its whole history, and the sample is installed beside
  it. The first run and **Add project** show two cards: **Try the sample** is gone. Viewers see
  Examples read only. No database migration (schema 10).
- Review: opening another case is announced politely to screen readers, with its place and title
  ("Case 2 of 6: Inbox"); a comment's text is read with its number and status; Escape on All
  cases or the case details gives focus back to the button that opened them.
- Hover labels stay while the pointer moves onto them, so a long label can be read (WCAG 1.4.13);
  Escape still hides them.
- Review: on a touch screen the first touch on the hidden (unpinned) dock shows it, and no longer
  presses the control under the finger that could not be seen.
- Review: the focus ring around the screenshot takes the chosen surround's colour, and a finding
  mark's focus ring is white inside black, so both show in the light theme and on any picture.
- Development: tests and every check except formatting and linting are removed; releases no
  longer run the smoke test or the vulnerability scan.
- Installation: `node /app/backup.js` in the backend image writes the default installation
  (database snapshot, every screenshot it names checked by SHA-256, the sample's markers and a
  manifest) as one uncompressed tar to standard output; `node /app/restore.js` reads it back onto
  an empty volume only, after checking the manifest and every hash, and refuses a newer schema.
  Both refuse with exit 2 when `BEETLE_DESIGN_POSTGRES_URL` or `BEETLE_DESIGN_S3_BUCKET` is set:
  back those up with their own tools. Backup works while Design runs; stopping it first is
  recommended. Guide: Back up, restore and upgrade.
- Upgrades: startup applies all missing database steps in one transaction, on SQLite and
  PostgreSQL, so a failed upgrade leaves the schema the previous release knows. Back up before
  upgrading; going back after an upgrade is restoring that backup and starting the previous
  release's images.
- Documentation: decisions are one list, evidence and engineering notes are removed, and the
  system docs are one short page per area.

## 0.10.0

Comment links, Playwright output uploaded from Home, a Help menu with Show labels and shortcut
settings, and pins placed from the keyboard. No database migration (schema 10).

- Review: **Place pin** in the comment box pins a comment from the keyboard. Press `c`, then
  Place pin: a crosshair point appears on the screenshot with its coordinates; the arrow keys
  move it 10 px (1 px with Shift), `Enter` places it and `Escape` goes back to the comment box.
  The point's place is said politely as it moves. Pins are placed in Beside and Alone, at any
  zoom; the pin is saved in image pixels like a clicked one. No new shortcut.
- Images: on arm64 the vulnerability gate excepts CVE-2026-124747 in busybox until 31 January
  2027, for the exact aarch64 revisions Alpine has not fixed yet; amd64 images carry the fix.
- Review, Matrix, Coverage and Findings: the **?** button opens a Help menu with **Guide**,
  **Keyboard shortcuts** and a **Show labels** switch; `?` still opens the guide. Show labels
  puts a short name under every icon in the top bars, the dock and the Matrix tools, kept in
  this browser. **Keyboard shortcuts** turns single-key shortcuts off one by one or all at once
  (then Alt+Shift with the same key works, Option+Shift on a Mac) and gives a letter shortcut
  another free letter; a letter in use is refused with the shortcut that has it. Shortcuts still
  never act while typing.
- Review: each comment has **Copy link**, which copies a link to that comment
  (`comment=<id>` on Review's link) and says "Link copied." in the status line; where the
  clipboard is refused, the link shows there in a read-only field, selected. Opening the link
  opens the comments panel on the comment, focused and outlined, and its pin pulses once (not
  with reduced motion), for any status and for Viewers. A link to a removed comment opens the case
  and says so. Review's status line now sits above the dock.
- Comment export: each item's **Open in Beetle Design** link opens its comment (`comment=<id>`).
  The report stays the same bytes for the same selection.
- Sign-in: the first owner sign-in matches `BEETLE_DESIGN_OIDC_OWNER_EMAIL` whatever the letter
  case, as Viewer entries already did. Before, a provider sending `owner@example.com` for a setting
  of `Owner@Example.com` was refused and nobody could become the owner.
- Home: **Upload a bundle** is now **Upload screenshots** and also takes a zipped Playwright
  output folder. The page reads only the archive's list of files: a bundle uploads as before,
  Playwright output opens a dialog with the project (from the file name) and revision label, and
  anything else is refused with nothing sent. **Check** sends the archive once as a dry run the
  installation keeps; **Import** publishes it without sending it again
  ([import guide](site/src/content/docs/guides/import-playwright.md#from-home)).
- API: `POST /api/v1/imports/{format}?dryRun=true&keep=true` answers `staged: { id, expiresAt }`,
  and `POST /api/v1/imports/staged/{id}` (owner, no body) publishes it: once, within 15 minutes,
  at most three kept; 410 `staged_import_gone` when used or expired, 404
  `staged_import_not_found`, 409 `import_busy`. Kept checks live under `staging/` and are swept at
  start. No database migration.

## 0.9.0

Projects, reviews and the rest of the durable state can live in PostgreSQL, optionally, with an
offline import from SQLite. An upload whose check has started can no longer expire under it.
Database migration: SQLite schema 10 adds the upload checking mark; it runs at startup.

- Database: projects, revisions, uploads, reviews, push token hashes, browser sessions, Viewers
  and the owner can live in PostgreSQL. `BEETLE_DESIGN_POSTGRES_URL` (with `sslmode` for TLS,
  which always checks the certificate) selects it, with `BEETLE_DESIGN_POSTGRES_SCHEMA` (default
  `public`) to keep installations apart. Writes that check before they change anything run one at
  a time; a review update still checks its version in the statement. A bad setting or a database
  that does not answer stops startup with the setting and an error code, never the password.
  Existing installations move with `node /app/import-sqlite.js`, which copies into an empty schema
  in one checked transaction and never changes the SQLite file, so going back is removing the
  setting ([database](docs/system/services.md)). Nothing changes without the setting.
- Uploads: a seal marks its upload as being checked in the database (SQLite schema 10), and expiry
  skips marked uploads in the same statement, so an upload whose check has started can no longer
  expire under it, and a check can no longer start on one that just expired.

## 0.8.0

Bundle files can live in S3-compatible storage and pending sign-ins in Redis or Valkey, both
optional, and the data ports are asynchronous. Without the new settings nothing changes. No
database migration (schema 9).

- Backend: the data ports are asynchronous, still implemented with SQLite only, so another
  database can sit behind the same contract later. Each check that guards a write (an open
  upload before a project removal, uploads being checked at expiry, which blobs a new upload
  already has, a Viewer's entry when their session is stored) now runs inside the store's
  transaction. A Viewer whose entry is removed while their sign-in finishes is refused.
- Storage: bundle files and thumbnails can live in an S3 bucket or S3-compatible service.
  `BEETLE_DESIGN_S3_BUCKET` selects it, with `_REGION`, `_ENDPOINT`, `_PREFIX` and
  `_FORCE_PATH_STYLE`; credentials come from the AWS SDK's chain. The database and upload
  staging stay on the data volume. A file is recorded only after the bucket has stored it, so a
  failed upload publishes nothing and resending the last chunk finishes it. A bad setting or a
  bucket that does not answer stops startup with the setting or the error code, never a key.
  Existing installations copy their files with `node /app/copy-blobs.js`, which verifies each one
  by reading it back ([storage](docs/system/services.md)). Nothing changes without the setting.
- Sign-in: pending sign-ins and the session-start rate limit can live in Redis or Valkey.
  `BEETLE_DESIGN_REDIS_URL` (`redis://` or `rediss://` for TLS) selects it, with
  `BEETLE_DESIGN_REDIS_PREFIX` (default derived from the origin). A sign-in is taken atomically
  and works once; the limit stays 10 per minute per address. A bad setting or a Redis that does
  not answer stops startup with the setting and an error code, never the password. If Redis stops
  answering later, signing in answers 503 `state_unavailable` until it is back; signed-in
  browsers keep working ([transient state](docs/system/services.md)). Nothing changes
  without the setting.

## 0.7.2

Matrix says "not captured" wherever nothing was expected, and saved sentences in Review go
away. No database migration (schema 9).

- Imports: a test skipped (`test.skip` or `test.fixme`) in some Playwright projects only expects
  nothing in those skins, so they are no longer counted missing. Cases may name their
  `expectedSkins` in the manifest.
- Matrix: a cell with no shot that nothing expected reads "not captured" instead of staying
  blank.
- Review: "Comment saved" and the other saved sentences go after six seconds; a failed save
  still stays until dismissed. The comment box's keyboard hint has its own line above the
  buttons.

## 0.7.1

Playwright imports are named after their project. No database migration (schema 9).

- A Playwright import whose config gives no product name is named after its `project` id,
  then its top folder, then `Playwright`.

## 0.7.0

Imports read what Playwright and axe-core generate, and the `beetle-lab` format is gone
(**breaking**). Also artboard zoom, less repeated text while comparing, and Playwright
reports made in a container. No database migration (schema 9).

- **Breaking: the `beetle-lab` import format is gone.** `POST /api/v1/imports/beetle-lab`
  answers 400 like any unknown format, and the `boards` option went with it. Import the
  suite's Playwright output instead ([guide](site/src/content/docs/guides/import-playwright.md)).
- **Playwright import from standard output.** Cases, sections (describe, else spec file), skins
  (projects) and viewports (image widths) come from the JSON report and the screenshots each
  test attaches with `testInfo.snapshotPath`; several at one width are variants. A shot one
  skin has and another lacks is missing there, "Missing in Darkroom · Scarab has it".
  `test.fixme(…, 'reason')` reads "Not captured: <reason>" and expects nothing.
  `beetle-design.playwright.json` may now name widths (`viewports`).
- **Failed comparisons.** The expected image is the shot; this run's actual and diff come with
  it (manifest `shots[].evidence`). Review's Beside, Alone, Swipe and Diff compare the
  baseline with **Actual · this run**; Matrix and Coverage mark "changed in this run".
- **Findings from axe-core.** An `accessibility-scan-results` attachment becomes a scan of
  its screenshot and a finding per violation node, with selector and HTML (`snippet`). A box
  comes from the node's `boundingRect` when the suite measured one; otherwise the finding says
  "Not measured on the screenshot" and why (`unmeasured`). Click a box, or press `Enter` on it,
  for the finding's details; `i` lists the case's findings with theirs.
- **Matrix and Coverage without a case list** show the groups and counts a run can have
  (changed in run, missing in one skin, not captured) and name sections **Spec files**.
- **Playwright import:** a report made in a container or on CI, imported as just its output folder
  (for example `dist/` with `report.json` and `results/`), now finds its attachments. Without
  `results` in the config or a `results.json`, the only JSON report at the top is used.
- **Zoom on the artboard.** A trackpad pinch, or Ctrl/⌘ + wheel, over the screenshot in Review
  zooms only the screenshot, from 10 to 800 % around the pointer, instead of the whole page;
  the bars and the dock keep their size, and a pair zooms together. The dock's size group shows
  the percentage; Fit, Width and 1:1 snap back. Keys: `0` Fit, Shift+`0` 1:1, `+` or `=` and
  `-` step. In Matrix a pinch steps through the thumbnail sizes like − and +. Safari's pinch
  gestures are handled too.
- **Each fact once.** Comparing, the status line drops "since <revision>" (the path's "vs" names
  Before), "Dimensions", "aligned at the top" and the Alone note; sizes that differ read
  `1440 × 1000 → 1440 × 900`, and Beside shows them on the captions instead. Added and removed
  captures say "no Before capture" and "no After capture"; their boxes say "No capture".
  Captions are "Before · <revision>" and "After · <revision>" in Beside and the skin names in
  Both skins; a screenshot alone, Alone, Swipe and Diff have no caption row, and Swipe's corner
  labels are gone. The Compare with menu's heading is "Compare with". In Matrix, a cell's name
  no longer ends "since <revision>" and removed captures sit under "Only in the earlier
  revision". A failed image says "The image could not be loaded".

## 0.6.0

Identity and Viewers. **Database migrations to schema 8 and 9: back up the data volume
before upgrading.** Both only add columns and tables; an earlier release refuses the migrated
database.

Identity: every comment, fix, resolution and decision says who made it, and the owner manages
the installation on one page. **Database migration to schema 8: back up the data volume
before upgrading.** The migration only adds columns; an earlier release refuses the migrated
database.

- **Who did what.** Review shows each comment's author with an avatar, "Fixed in <revision>
  by <name>", "Resolved by <name>, <date>" and "Approved by <name>" or "Changes requested by
  <name>". Names come from the owner's sign-in; a local installation signs as **Owner**, the
  push token as **Agent (push token)**. Comments written by earlier releases read as the owner.
- **Account.** Home's right pill shows the signed-in owner; its menu has the email, the
  provider, **Installation** and **Sign out**. Sign-in now also asks for the `profile` scope.
- **Installation page** (`/installation`): access, sign-in provider, owner, push token
  (**Manage push token**) and the browsers signed in, each with **Sign out**, and **Sign out
  everywhere**.
- **Comment export** names each comment's author in the list and the report.
- **API.** Review answers and the comment list carry `people` (names, never emails); new
  comments are written by `user:<id>` or `local` instead of `admin`; resolutions record
  `resolvedAt` and `resolvedBy`; `GET /api/v1/session` adds `account`. New:
  `GET /api/v1/installation`, `GET /api/v1/sessions`, `DELETE /api/v1/sessions` and
  `DELETE /api/v1/sessions/{id}`.

Viewers: on a network installation the owner lets other people open everything, read only.
**Database migration to schema 9 (after identity's 8): back up the data volume first.** It
only adds tables and a column; an earlier release refuses the migrated database.

- **Allow-list.** Installation has a **Viewers** row: add an exact email or an `@domain`,
  remove one with an inline confirmation that says how many sessions end. A domain admits
  that exact domain only, never its subdomains; every Viewer needs a verified email.
  Removing an entry signs out at once the Viewers it no longer admits. Network only.
- **Read only.** A Viewer opens every project, shared link and case and exports comments.
  Remove, New comment, Resolve, Approve, Request changes and pins are hidden, a **Read only**
  note says why, and `c`, `a` and `r` in Review say read only.
- **Sign-in** says why it was refused: "Email not verified" (`email_unverified`), "No
  access to this installation" (`not_allowed`) or "Your session ended" (`session_ended`).
  The codes `unverified` and `not_owner` are renamed.
- **API.** Every session has a `role`, `owner` or `viewer`; `account.kind` can be `viewer`.
  Every route declares the roles it admits, and the server refuses a Viewer's write with 403
  `forbidden_role` (it replaces `owner_required`). A request whose session has ended answers
  401 `session_ended` on a network installation. New: `GET` and `POST /api/v1/viewers` and
  `DELETE /api/v1/viewers/{id}`. Error answers may carry a `reason`.

## 0.5.0

Comment export: open review comments as one Markdown report for a pull request or issue.
No database migration: the schema is the same as in 0.2.0.

- **Export comments.** In Review, **Export comments** at the foot of **All cases** (or `e`)
  chooses open and reopened comments, previews one Markdown report grouped by case, and copies
  it or downloads it as `.md` for a pull request or issue. Comments made on the revision under
  review are chosen; earlier ones only when ticked; fixed and resolved ones never. Each comment
  has a stable `BD-` reference and a link to Review on the revision it was made on; its text
  stays plain (Markdown escaped, mentions and links in code spans). The report has no time and
  no author, so the same choice gives the same text. Nothing is posted anywhere and the review
  does not change. New API: `GET` and `POST /api/v1/projects/{p}/comment-export`. No database
  migration.

## 0.4.2

- **Oversized bodies answer JSON.** An import over 4 GiB, or any other request over its
  route's limit, gets `413 body_too_large` as JSON, as the API reference says, not nginx's
  HTML page.
- Network installations can use a private origin for server-side OIDC requests.
  Browser sign-in keeps the existing HTTPS issuer and callback URL.

## 0.4.1

Sign-in failures in line with the approved design. No database migration: the schema is the
same as in 0.2.0.

- **Sign-in failures have pages.** A sign-in that does not finish returns to the sign-in page
  and says why: email not verified, not the owner (with **Use another account**, which asks
  the provider for its sign-in form again), expired, failed, provider unreachable or too
  many attempts. Before the first sign-in the page reads **Set up the owner**. Before, the
  provider's return answered raw JSON. `GET /api/v1/auth/oidc` adds `owned`.

## 0.4.0

Revision comparison, and every screen in line with the approved design. No database
migration: the schema is the same as in 0.2.0 and 0.3.0.

- **Sign-in card.** A network installation's sign-in page is the approved design's centred
  card: the mark, "Sign in to Beetle Design", the installation's host and the provider's,
  **Sign in with** the provider's host, and how long a session lasts. The new public
  `GET /api/v1/auth/oidc` gives the provider's host (the issuer's host only) and
  `sessionHours`.
- **Case in the path.** Review's path shows the case as its review mark, its id and one dot
  when it has problems, as in the approved design; hover it for the problems. Screen readers
  hear the status and the problem count.
- **States follow the approved prototype.** A failed save is a banner above the dock that says
  what was not saved and why, with **Try again**; a review changed outside this browser (checked
  on focus and every 30 s) is a warning banner with **Reload**; after the last decision, "All
  N cases reviewed" gives the totals and the next step. A link to a case the revision lacks is a
  card with **Open all cases**, and while a revision opens or the case is unknown the loop and
  the dock stay, dimmed. The Matrix says "No cases match these filters." at the top left with
  **Clear filters**; an unreadable image says why. Home's first run and **Add project** (now a
  modal dialog) show three cards with a drop zone and **Try the sample**; a refused upload's
  **Details** opens its own page.

- **Home shows review progress.** Each project row shows its latest revision ("Revision … ·
  imported …"), cases approved, changes requested and open comments, a bar, and how many cases
  are not reviewed, as in the approved design. `GET /api/v1/projects` adds `latest.review`
  (`approved`, `changes`, `openComments`). Bundle counts are in the Matrix's top row and
  Coverage.
- **Review panels follow the approved design.** **All cases** and **Comments** are side panels
  from under the top bar to the dock, each closed with a × button. All cases offers **Problems
  first** or **Section order** (were Review order and Sections), says the review's progress
  ("0 approved · 0 changes · 0 open comments") instead of the bundle counts, and lists each case
  as a status circle (filled when approved or changes were requested) and its id, with its
  comment counts. Comments is titled "Comments · N", with **New comment**, the decision line
  with its status dot and a bordered note when there are none.
- **Coverage and Findings follow the approved design.** A larger page title and lead, then
  groups in two columns. Coverage puts Expected but not captured, Known issues, Captured but
  not in the case list and No board reference (was No board) on the left, each a status chip
  with its count over a bordered table of case id and detail (missing shots marked
  **missing**), and Not scanned on the right ("k unscanned shots" per case). Findings groups
  by rule with its count; each row is the case id, skin and viewport, the message with its
  selector, and a severity chip. With no findings it says how many shots were scanned and
  were not, with **See unscanned shots**, which opens Coverage.

- **Compare revisions.** **Compare with**, a clock icon in the path after the revision, picks an earlier revision (Before);
  `before=` in the link keeps the pair across reloads, Back and Forward and new uploads.
  Review shows Before and After side by side at one scale, with a status line (changed with
  its regions, unchanged, added, removed or ambiguous), numbered region outlines on After
  that open Swipe at 1:1, a removed capture alone with comments and decisions off, and a
  choice of capture for an ambiguous slot. The dock's comparison adds **Swipe** (an ARIA
  slider) and **Diff** (After dimmed, changed pixels lit), against Before or, when not
  comparing, the board. Matrix adds **Changed since** in the filter panel: changed and added
  tiles ringed, removed captures in a last section, the change counts first. Links that name
  a revision of another project, failed loads and a single revision each say so, with a way
  on ([guide](site/src/content/docs/guides/compare-revisions.md)).
- **Revision comparison API.** The backend half of D1 comparison.
  `GET /api/v1/projects/{p}/revisions` pages a project's revisions, newest first.
  `GET /api/v1/projects/{p}/compare?before=&after=` matches two revisions' captures by case,
  variant, skin and viewport and counts them changed, added, removed, ambiguous or unchanged;
  unchanged entries are listed only with `unchanged=1`.
  `GET /api/v1/projects/{p}/compare/regions?before=&after=` outlines where two of the
  project's images differ, at most 20 boxes ([comparison](docs/system/comparison.md)).
- **Compressed answers.** The web container gzips the app's own files and the comparison
  index when 1 KB or more. Images, imports and every other API answer are sent as they are.

## 0.3.0

Breaking: the command line and the `setup` service are gone; everything runs over HTTP
([decision 020](docs/decisions.md)).

- **No command line.** The `beetle-design` command is removed. Import a bundle, a Beetle Lab
  suite or a Playwright run with `POST /api/v1/imports/{format}` and a .zip (`curl` is
  enough; `dryRun=true` replaces `--dry-run`), and exchange `review.json` with `GET` and
  `PUT` and `If-Match` in place of `review pull` and `review push`.
- **No setup service.** The backend creates its data folders, migrates the database and
  installs the sample before it listens. `docker compose run --rm setup token` is gone: use
  **Manage push token** on Home or the push-token API. After upgrading, run
  `docker compose up -d --remove-orphans` once to remove the old `setup` container.
- **Push token management.** Create or replace the installation token from Home through
  the browser API. The Add project panel links to the upload API.
- **Import a .zip over HTTP.** `POST /api/v1/imports/{format}` takes a bundle, a Beetle Lab
  suite or a Playwright report as one .zip (up to 4 GiB) with the push token, so a CI job
  needs only `curl`. The installation unpacks it with the same rules as **Upload a bundle**,
  converts it and publishes it like a push; the import shows under **Uploads** on Home.
  `dryRun=true` runs every check and publishes nothing. One import runs at a time.

## 0.2.0

- **Network sign-in.** Network installations use OpenID Connect in place of
  browser pairing. Configure an issuer, a confidential client and the initial
  owner's verified email before upgrading. Projects, reviews, and CLI push
  credentials stay in the installation. Loopback access is still available.

## 0.1.2

Small follow-ups to 0.1.1.

- **Guide names.** The guide dialog is called "Guide" on every screen. Its last button
  is **Start reviewing** on Review and **Back to Matrix**, **Back to Coverage** or
  **Back to Findings** on the other screens.
- **Matrix fold in the link.** Opening "more viewports" adds `more=1` to the link (in
  place, like the filters), so a reload or a shared link keeps them open. A fresh visit
  starts folded.
- **Finding links across a grid line.** A box-keyed finding link with no exact match takes
  the finding of the same rule and shot whose box is nearest the link's box, within 16 px
  on every edge (the first in manifest order on a tie). Selector keys stay exact.

## 0.1.1

Follow-ups to 0.1.0 from the first review of the release.

- **Resolutions name revisions by id.** An agent still writes the label it pushed (or a
  revision id) in `resolution.revision`; the installation stores the id of the newest
  revision of the project with that label, and refuses a label no revision has with 422
  `review_refused`, asking to push that revision first. Resolutions stored with a label are
  read as the matching revision's id. `review.json` stays version 2.
- **Exact check on fixed comments.** The Review screen compares a fixed comment's
  screenshot with the same shot in the revision with the fix, not the revision on screen,
  and names that revision: "Fixed, but the screenshot in revision X is the one this comment
  was made on", or that it changed there, or that X lacks the shot.
- **Finding links.** A finding's key is now its rule, its shot and the scan's `selector`;
  only without a selector is it the box, rounded to a 16 px grid. A finding whose box moves
  a few pixels keeps its link. Links made by 0.1.0 may say "The linked finding is not in
  this revision".
- **Guide on every screen.** The **?** button sits in the same place on Review, Matrix,
  Coverage and Findings, so the screens pill keeps its width, and `?` works everywhere.
  Away from Review the guide starts at the screens step.

## 0.1.0

The first release: phase D0. Install with Docker Compose, push screenshot bundles, review
every case, and share decisions and comments with agents through `review.json`.

- **Installation.** `docker compose up -d` starts a one-shot `setup`, the backend and the
  web server on `127.0.0.1:4570`. Every service is read-only, drops all capabilities and
  has CPU, memory and process limits; data lives in one named volume. Images are published
  for amd64 and arm64.
- **Sample project.** `setup` installs a small made-up project through the same checks as a
  push, so a first-time reviewer can learn the viewer. `BEETLE_DESIGN_SAMPLE=off` skips it.
- **Push.** `beetle-design push bundle <folder>`, `push beetle-lab <web/visual folder>` and
  `push playwright <folder>` (a JSON report or snapshot folders) send a bundle with a push
  token from `docker compose run --rm setup token`. Only files the installation lacks are
  sent; small files go several to a request, four requests at a time. `--dry-run` checks a
  bundle and sends nothing.
- **Upload a bundle.** Pick or drop a .zip on Home. The page reads it, refusing hostile
  archives, then sends it through the same steps and checks as a push.
- **Checks at seal.** The whole bundle is refused, with a sentence naming the problem, if
  its manifest, hashes, sizes or any image fail. Every image is decoded once and gets one
  thumbnail.
- **Home.** Projects with thumbnails and their latest counts, uploads in progress and
  refused ones with Details and Remove, **Add project**, and removing a whole project.
- **Review.** One case at a time beside its board or other skin, at fit, width or 1:1 on a
  neutral surround; comments pinned on the screenshot; Approve and Request changes; a queue
  that puts fixed comments and problems first, or section order; a first-use guide; keys
  for everything.
- **Matrix.** Every case by skin and viewport as thumbnails, with filters and search in the
  link, Fit scale, a fold for rare viewports and a magnifier; fast at 20,000 shots.
- **Coverage and Findings.** Missing, unlisted and unscanned shots, known issues and cases
  with no board; findings by rule, each opening its screenshot with the box drawn. A shot
  no tool checked is never counted as clean.
- **Review file.** `review.json` holds decisions and comments for a project. `beetle-design
  review pull` and `review push` let an agent mark comments fixed; the reviewer resolves or
  reopens them. Decisions record the revision and screenshots they were made on.
- **Security.** One browser session per client with CSRF on writes, pairing codes for
  network access, socket limits and fixed error sentences, a strict CSP, actions pinned by
  SHA and images by digest, image scans and SBOMs in CI.
- **Accessibility.** Every screen passes axe (WCAG 2.2 AA) in light and dark, with keyboard
  checks, in CI.
- **Docs.** User documentation at `/docs/` in every installation.
