# Web app and docs site

The browser app in `web/src` (layout in [web/CONTEXT.md](../../web/CONTEXT.md)), served by
Nginx (`web/container/`). Every API body is checked against its contract before a view sees
it. Review state, comparison and export screens are in [review](review.md),
[comparison](comparison.md) and [comment export](comment-export.md).

`app/pageTitle.ts` names the active route and workbench view in the browser tab, excluding project
names and query values. Dialog focus follows visible, enabled controls, including selects and
text areas. A dialog left open during a resize still handles keys below the workbench width.
Consent actions stack when space runs out. Matrix cells use an outline in forced colours.

A design composer accepts one send at a time. When the server may have committed a change
without returning a usable response, the review refreshes and asks the reader to check it before
sending again; the retry carries the same [comment id](designs.md#comments-and-decisions), so it adds
no second one. A press that missed belongs to its draft and clears on choosing an element, starting
a new draft or closing the composer.

`app/useConfirmedWrite.ts` handles submissions in organisation, project move, service account
and token dialogs. It blocks a second submission while the first is pending. A lost response
refreshes the relevant lists and leaves the outcome unconfirmed. Project settings writes run
in order per project and refresh the settings and affected lists after an uncertain result.
The browser never automatically repeats these writes.

The app loads workbench routes and styles on demand. Hover or keyboard focus on a project starts
the route download. If the page cannot open, its error message offers **Reload**.
Opening a design from its card starts reading the version the card shows alongside the route. The contracts
generator emits a separate precompiled validator per schema so unused checks can stay out of the
entry bundle. Heavy reads accept the query's cancellation signal, with separate limits of two
concurrent design preview reads and two historical design file reads. The foreground can open immediately.

A tab opened before an upgrade notices it (`app/upgrade.ts`): when it is shown again, and when an
answer fails its contract check or a route chunk fails to load, the page compares the `version` of `GET /api/v1/health` with the
version it was built as; nothing is polled. A tab holding nothing reloads itself, at most once for
each version (kept in `sessionStorage`, so an old page served again by a cache or during the upgrade
does not loop; without that storage it never reloads itself). A tab with a comment box or dialog
open, or a field someone changed, stays, with the banner "Beetle Design was updated. Reload to
continue." and **Reload** (bottom centre). A development server's page does
neither.

## Home (`features/home`)

- Projects are those of one organisation. The top bar names it (`components/OrgSwitcher.tsx`): a
  menu of your organisations with their project counts, **Members and settings** for its Admin and
  **New organisation** for the Owner and installation Admins; with one organisation and none of
  those, the name alone. The browser remembers the one open (`app/organisations.ts`).
- No answer for 400 ms: "Opening projects". No answer: "Beetle Design is not
  answering"; an answer that breaks its contract: what is wrong with it. Both with **Retry**, never
  an empty list. A moving bar runs while it opens (still under reduced motion). With nothing to
  show this is the centred message; with projects already shown it is a banner.
- Uploads not yet published float at the bottom right of Home, and this page's own upload on every
  page (`home/upload/UploadPanel.tsx`,
  state in `Uploads.tsx` above the routes): open with bytes and files sent, checking with images
  checked; refused with **Remove** and **Details** at `/uploads/{id}`. This
  browser's own upload can be cancelled while it is read or sent. Retry keeps the original bundle
  and organisation. With an upload id it first follows checks to completion, uses an already published
  revision, or starts over after successful removal or an explicit `upload_not_found`. A failed status
  request leaves Retry available. The panel fits the viewport and exposes named progress bars to
  assistive technology.
- The list (`useActivity.ts`) is read when a page opens, on coming to Home and on return to the
  window. It is asked again every 2 s only on Home while an upload is open or checking, or while
  this tab's own upload runs. On Home, once none has moved for 3 minutes, every 60 s.
- One row of title, search, chips and **Add project**, then a grid of cards: four in a row, two under 1240 px. Examples (ids starting with `_`) are cards marked **Example**.
- Home asks for [project summaries](api.md) with `?summary=home`. The response includes review
  counts, the current design version, label and date or a screenshot thumbnail URL. Each design
  card can request its preview without reading version history. A server without these fields
  still supplies them through individual reads.
- Home and the design Matrix share `components/WindowRows.tsx`. Only rows within 240 px of
  the viewport and a row with focus mount. Each omitted range takes one spacer. The window
  measures mounted rows, estimates the others by row type and locates scroll positions by
  binary search. Tab and Shift+Tab across a spacer bring the adjacent row into view.
  Cards announce their position and total. Search and filters operate on the whole list.
  Browser find can only see mounted text.
- A card (`ProjectCard.tsx`): one picture (a thumbnail of the design's first screen, else a thumbnail of the
  newest revision), the name, a dot for a design, one status line and the progress bar. A design's
  picture, version, counts and link are of its newest named version, its head while none is named.
  It counts screens and shows the failure count from the last completed pass in this browser for that
  version and check revision. Until then the card omits load status. Home keeps up to 200 such summaries
  and starts no coverage pass. Screenshot cards use a lazy image for the first pictured case.
  The server picks the theme and redirects to the thumbnail blob. Screenshots count
  states. Its version and date show on hover and focus, and on touch stand under the status.
  Whoever may move or remove it has a menu (**More**): **Settings**
  ([project settings](#project-settings-featuresproject-settings)), **Move to another organisation**, for an Admin of
  its organisation and of another, and **Remove**, for the project's Admin. The move dialog lists who will gain access, have
  another role or lose access; where only the Owner may move it, it says why and Move stays off.
- Search is by name. The chips' counts do not follow the search (`tally.ts`): **Needs you** is a fix
  to check, something not decided or an approval not yet compared with the version the card shows;
  **Changes requested**; **Approved** (everything is);
  **Examples**. Examples are counted in **All** and **Examples** only, and no other chip lists them. Nothing to show says why in the middle, with one way out.
- An organisation with no project says "No projects yet", with **Add project** for its
  Admin. A new project goes into the open organisation; the dialog says so, and the push command
  names it with `--organisation` when it is not the default. The dialog has three cards: With
  your agent (the MCP address, the command for Claude Code or Codex, a first request), Command line (install,
  sign in, push; Create a token) and Upload a .zip (read by `home/upload` and sent like a push;
  Playwright output opens the [import dialog](imports.md#staged-imports)). While the dialog follows an
  upload, the uploads panel is hidden: it would say the same.
- Every dialog stands in the middle of the window where it fits.
- An unknown `/projects/sample/...` link points to `_sample` with the same query.

## Shared look

Pieces every screen uses, so a screen only arranges them.

- `styles/design/tokens.css`: the design's tokens as `beetle-design sync web/src/styles/design` writes
  them ([the files an app takes](designs.md#the-files-an-app-takes)): colours for both themes
  (`--color-*`), fonts (`--font-family-ui`, `-code`), type sizes (`--font-size-12` to `24`), spacing
  (`--space-*`), radii (`--radius-*`), shadows and motion; what a place is for (`--size-control-*`,
  `--edge-width*`, `--type-*`, `--color-accent`); and the parts' own tokens (`--button-*`,
  `--field-*`, `--card-*`, `--dialog-*`, `--menu-*`, `--chip-*`), which the shared controls, the
  dialog, the menu and the cards use, so that a skin changes a part by its tokens. A part's token is
  worked out at the root: a place that gives a colour another value (the Matrix's surround) gives the
  part's token too. Never edited by hand, and kept from Prettier: change the design, then sync.
- `styles/tokens.css`: what the design does not give: `color-scheme`, `--font-size-11`, the two
  weights, the edges (`--edge-quiet`, `-strong`, `-field`, `-menu`), a field's edge under the pointer
  (`--field-edge-hover`), the ground under a live page (`--live-paper`), the captions of the mid and
  light surrounds (`--stage-cap-*`) and the solid band colours. It defines no name the design's file
  does. A thing has a border or a fill, not both; only
  floating things cast a shadow.
- `styles/controls.css`: buttons (`.btn`, filled, at most one a view; `.ghost`, `.plain`,
  `.danger`), `.icon-btn`, `.tab`, `.seg` (`.tray`), chips, fields, badges, status marks and
  the one selected style (tint, inset outline, heavier weight).
- `styles/frame.css`: the two top pills (`.rv-path`, `.rv-bar` with `.rv-tabs`, `.rv-loop`,
  `.rv-end`), side panel frames, the bottom bar and the dialog.
- `components/Select.tsx`: the one native drop-down (Audit filters, Inspect's Part, a screenshot's variant).
- `components/Menu.tsx` with `styles/menu.css`: the one menu; a screen only says what its rows are.
  A button (`MenuButton`) opens a card (`MenuCard.tsx`) of one-line rows:
  action, link, choice (the chosen one filled and ticked) or switch; a grey line or heading divides
  groups. No menu shows a title of its own: what it lists is its accessible name, and only a section inside it (Break UI, in Content) has a heading. One menu is open at a time. Status is grey at the right; what else
  there is to say is its hover label; a row that is off says why in a few words as its status,
  with the whole reason as its label. A consequence is never only a hover label: it is asked about
  or written where it is chosen. A card stands below its button (top
  bar), above it (bottom bar) or beside the left panel (`menuPlace.ts`), stays in the window,
  scrolls inside when long, and is drawn in the browser's top layer so nothing cuts it off. Enter,
  Space or ↓ open on the chosen or first row, ↑ on the last; ↑ ↓ Home End and a letter move; Escape
  closes back on the button, Tab or a press elsewhere closes. `components/PanelChoice.tsx` is the
  left panel's flat row (Theme, Content), filled from edge to edge; its menu opens as the mouse rests
  on it and closes as the mouse leaves both (`hoverOpen.ts`), and a press or a key works as elsewhere.
  Its first choice stands level with the row.
  Only a mouse that moved there opens such a menu, so a button that comes under a resting pointer (the
  bar widening under Play) opens none, and the next press on a live page reaches it.
- `components/FloatingBar.tsx`: what the chosen tool adds (Play's controls, the slider of
  Opacity), in its own rounded bar 8 px above the bottom bar, centred on its button, kept within the
  bar's width and 8 px short of the right panel, and next after the bar in the tab order. It hides
  with an unpinned bar, and a banner stands above it. It slides out from behind the bottom bar and
  back; one that takes another's place goes on from its box.
- A status banner (`components/Banner.tsx`) has its dot on the first line of its message.
- `components/ViewDock.tsx`: the bottom bar of every review screen. A screen gives its controls by
  group and the bar keeps one order: panel, look, size, zoom, surround, view, compare, play, note.
  It stands in the middle of the window on every view, designs and screenshots, and is never wider
  than the window less both edges; unpinned, its zone is as wide as the bar, with the handle in the
  middle. The live design stages (Review, Compare, Compare on variants) use it through
  `features/design/StageBar.tsx`, whose types require panel, size, zoom, surround, Focus and pin,
  Compare and the modes; one that does not apply is passed off, with its reason.
- A dialog is at most 640 px high. Its one long list takes `.dialog-list`, or is a `DialogList`
  (`components/DialogList.tsx`) when its rows hold nothing that takes focus.

## Motion

`components/motion.tsx`, with the `animate` of the [Motion](https://motion.dev) library (`motion`,
MIT; `motion/mini`, so the browser's own animations). Durations and easing are the `--motion-*`
tokens. Hover, press and focus colours and a switch's knob stay CSS (`styles/motion.css`).

- **Nothing empties.** What is on screen stays until what replaces it has drawn, then gives way. A version of
  the design someone chooses is the exception: after 150 ms the bars name it and the stage says it is opening
  (`design/useOpening.ts`). The view before is kept unseen and goes on with the version when it arrives.
  The version menu closes without a fade, which drawing a whole design would interrupt.
- **Views are pages in a row.** Home, Review, Matrix and Checks stand in the order of their tabs
  (`components/Held.tsx`, `useViews.ts`): a press slides the old one out and the next in from its own
  side. A change that has no side, such as Compare or the other side of the project, comes in over the
  old one in place. A slide waits at most 250 ms for its view to draw, one in place 600 ms (`drawn.ts`:
  no `data-pending`), and never for a picture.
- What a view draws while it is still sliding in, as when a project Home opens is still loading, goes with
  the view and comes in once, as a late picture does. A bar both views have stays where both have it
  (`glide.ts`).
- A view left behind is kept, hidden and with its effects stopped (React's `Activity`), so going back
  finds it as it was, scrolled where it was. A live page that missed its frame's word while it was
  hidden is asked again, or started again (`LiveFrame.tsx`).
- A page still on its way in shows the view its address asks for at once, whatever it showed when it
  was left (`useViews.ts`), so the Design / Implementation toggle is one move in both directions. A
  hidden view is not asked whether the page has drawn, nor for its colour.
- The right panel's tabs slide the same way (`components/panelPages.ts`).
- A slow part arrives over a quiet fill, with no words, and pictures that come close together come
  together (`components/pictures.ts`). One already seen is there at once.
- **A screenshot on the stage is never blank** (`features/review/usePictureLoad.ts`, `SteadyPicture.tsx`): going to
  another of the same size, the first stays until the second is decoded; its thumbnail comes over it after 400 ms.
  Any other shows its thumbnail until then. Once it is there, the screenshots a step away are fetched and
  decoded, the next one first (`useNeighbours.ts`), so Previous and Next draw at once.
- What both views have stays through the slide: the path, the top right bar, the bottom bar and the
  two side panels go from their old boxes to their new ones (`glide.ts`, `travel.ts`), over the views,
  clipped by the surface as it grows. One only one view has comes or goes by itself. A second press
  during the move goes on from where they are.
- **Ways of comparing** keep their pages. Beside, Alone, Swipe and Opacity move each board from where it
  stood to its new place and size (`components/boardMoves.ts`); a screenshot on view is drawn back to
  the handle. Between two versions, Swipe and Difference are drawn unseen and come in over the pair
  (`Keep` with `fades`).
- **A board that fills the stage changes in one frame** (`features/design/FilledStage.tsx`: Stylesheet
  pages, component pages and sheets). Another page is drawn out of sight over the one on view, which
  stays as it was; the two change places once the new one has its size and scale (no change for four
  frames, at most 1.5 s), at once, as a screen's states do. A component page also draws anew this way
  for another room (a panel opened or closed) or viewport: the old drawing is held where it was, then
  the new one goes to its box. A Stylesheet page keeps its frame for another room, and with it where
  its long page was scrolled. Such a board is never stretched: where its shape changes it moves by
  `translate` and a clip uncovers what grows (`resize` in `boardMoves.ts`). With reduced motion it
  only changes places.
- **An artboard goes where it is laid out.** After a press that changes its place or size (Fit, Width,
  1:1, + and −, a viewport, a panel, Show labels, focus mode, Full screen, a way of comparing), and
  when one view or stage takes another's place (Compare entered or left, the other side of the
  project), a live page or screenshot grows or shrinks from where it was, by transform alone (but for
  one that fills the stage and changes its shape, above): no frame is loaded again, and a caption is at its new place at once (`followBoards`, `growFrom` in
  `boardMoves.ts`). The keys for these move it too. Pinch and wheel zoom stay under the fingers.
- **The Matrix's cells** go to their new size and place for −, +, Fit and their keys, on both sides: those
  in view alone, by transform, from where they are seen (`movingCells` in `boardMoves.ts`). A pinch or
  Ctrl/⌘ + wheel stays under the fingers. Names and row heights take the new size at once.
- The mark of the chosen tab or switch slides, for a press on it alone.
- On Checks the problem shown stays until the next one's picture is in, or for 250 ms (`components/Keep.tsx`).
- A panel opened or closed by a press comes or goes, one opened by a comment's pin or a finding's
  number too. Menus, dialogs and the comment box come in
  and go; what goes is an inert copy, so the page never waits. What came once does not come again as a
  kept view is shown. A second press ends a panel tab's turn or a stage's change under way.
- A bar that changes its size for a press (`barMove.ts`), such as when Compare's ways open in it or
  Show labels is turned on or off, is laid out at once as it will be. Each control goes there from where
  it stood, by `translate`, what is new comes in as there is room for it, and an element of its own
  draws the surface growing or shrinking behind them, so nothing is cut or stretched. The strip of
  the names slides out from under the bar and back, and the right panel, the board, a Review's screenshots
  and the Matrix make room with it, each moving to its new place.
- Keyboard shortcuts switch at once, except that an artboard or a Matrix cell goes to its new place and size. With
  reduced motion nothing moves.

## Chrome and Installation

Top right: **Docs** (`/docs/`), the theme button and, on Home, the account menu (the name, with
email, role and provider on its hover label; **Installation** for the Owner and installation Admins, **Your tokens**, **Sign out** over the network). The theme
follows the system until chosen; `localStorage`, applied before first paint by
`public/theme.js` (`data-theme`).

Installation (`/installation`, `features/installation`, Owner and installation Admins), tabs by `?tab=`:

- **General:** Access, Sign-in provider, Owner, Old screenshots (the newest 20 versions of each
  project or all, what they use, Save; turning clearing on first says how many versions lose their
  pictures and what that frees, and asks), Connect an agent (the `/mcp` address with Copy,
  the `claude mcp add` line with the address alone, the token alternative with a link to the
  Tokens tab, and the skill download), Sessions
  (this browser alone, or with others a list of them all, each with when it signed in and ends and
  the others with **Sign out**; and **Sign out everywhere**). A local installation says that there
  is no sign-in.
- **Members:** everyone who has signed in and is not removed. Those with no access yet come first,
  with **Remove** and **Give access** (organisation, role, projects); the blocked come last, under
  **Blocked** with their count (only when there are any), with **Remove** and **Allow again**.
  **Remove** asks first. Installation Admin is given by the Owner only, and asks first where
  the person loses roles by it (making an Admin clears them; removing Admin leaves no access and
  revokes their tokens); **Block** asks
  first. A local installation shows the message **Network only**.
- **Service accounts:** name, client ID (or subject), permissions, the organisations covered, last use,
  **Edit**, **Disable**/**Enable** and **Delete** with a confirmation; **Register machine**, and
  **Seen, not registered** with **Register**, which fills the subject and client ID. Off, or with
  nothing registered or seen, the page is one message that says why; **Network only** locally.
- **Tokens** (`features/tokens`): **Yours** or **Everyone's**, each token's permissions, expiry
  (marked when 14 days or less off), last use and **Revoke** with a confirmation. **Create token**
  asks for a name, 30 days, 90 days or 1 year, and the permissions the role allows; the secret
  shows once in a second dialog that Escape does not close. **Create token** is at the end of the
  Yours / Everyone's row; with no token on the Installation tab it is in the message instead. Others than the Owner and Admins
  have the same list of their own at `/tokens`; **Your tokens** in the account menu opens it, with
  the **Connect an agent** row (`components/ConnectAgent.tsx`) below the list.
- **Audit:** filters by kind, actor, project and window in one row, with **Clear filters** once one
  is set; **Load more**. The line saying how long events are kept stands under the list, or in the
  message when there is none.

Consent (`/consent?request=`, `features/consent`): where an MCP client's sign-in asks. Signed
out, the sign-in page comes first and returns here. It shows the client's name (unverified), who
is signed in, the permissions as checkboxes within the role (read fixed, upload unticked), where
it returns to, the projects and the 30 days (a return address that is not this computer adds a
warning naming its host, and only read is ticked), with **Deny** and **Approve** (**Approve read only**
for a Viewer); an answered or expired request says the sign-in is over. No Docs link or account
menu.

**Messages** (`components/Message.tsx`, `styles/message.css`): every empty, loading, not-found,
refused and not-answering state is a drawing or the mark, a title, a line and one or two buttons,
centred in the space between the visible parts; in a panel it is small and has no drawing. Sign-in,
consent, not-found and a refused upload are one such message in the middle of the window. A message fills the room
its panel, list or cell has left and centres itself in it, both ways (nothing found, nothing chosen, still
checking, could not be read); no other style places it. A hint under something listed is a line, not a message. A signed-out page
has no Docs link in its top bar.

**No access yet** (`components/NoAccess.tsx`): a person with no role sees this, their name, email
and **Sign out** on every route.

Organisation (`/organisations/{id}`, `features/organisation`), tabs by `?tab=`, for its Admin:

- **Members:** its people and roles, on the whole organisation or chosen projects. **Add person**
  picks from everyone (installation) or takes an exact email, looked up as it is typed.
- **General:** the name; **Delete** for the installation, off while it holds a project or is the last.

Roles (`app/account.ts`): Home shows Add project and uploads to an organisation's Admin. A
Viewer's review draws no write control, and `c`, `a` and `r` say read only in Review's status
line; no chip names a role. A
project Admin who is not an Admin of its organisation has no screen for members; the API serves it.

### Project settings (`features/project-settings`)

`/projects/{p}/settings`, tabs by `?tab=`, for anyone with a role on the project. It opens from **Settings** in the
card's menu and from the project's name in a project's top bar, which is a link to it.

- **General:** the name, with **Save** (off while unchanged); the organisation, with Home's **Move** dialog for whom
  Home offers it; **Remove**, Home's dialog, for the project's Admin. After a move or a removal, Home.
- **Checks:** **Largest text**, 100, 130, 150 or 200 %, saved as it is picked and returned to the saved value if
  saving fails; **Right to left**, on or off as the design's `design.json` says, not editable here. A project
  without a design has no Checks tab, and so no tabs.

Who is not the project's Admin reads the values as words. An [example's](uploads.md#sample) name and largest text
cannot be changed by anyone; its move and removal are as on Home. The largest text is the project's, not a
version's: it applies to every version, makes none and changes no approval.

Text fields (the invite and import fields, the Matrix search, the comment box and the copied link) have a 3:1 boundary, `--color-field-line` (hover `--field-edge-hover`), and a 1.5 px ink ring on focus, on the boundary, with no outline outside it; in forced-colours mode an outline inside the box draws both. A line to type in (`.vw-input`, `.im-input`) is the design's one text box, on `--field-surface`; Home's search, on the page itself, and the comment box fill with `--color-float`.

## Review (`features/review`)

`/projects/{p}/review?case=&shot=&finding=&comment=&revision=&before=&mode=` opens the latest
revision unless named, one case at a time. Nginx serves `index.html` for any path.

- **Versions**: revisions are named v1, v2, … in the order they were uploaded (`revisions.ts`),
  on every screenshot screen; the bundle's label (a commit, or other words) is in the version's
  menu and hover label. The name in the path (`VersionPicker.tsx`) opens
  **Implementation versions**: each with its date, and on its hover label its commit or label and
  the design version it was built from; choosing an older one opens it (`revision=`); **Compare v2 with v1** at the end. A
  revision older than the first 50 keeps its label until the list is read that far.
- **Stage**: the shot beside its board or other skin, at Fit, Width, 1:1 or zoomed 10–800 %
  (pinch or Ctrl/⌘ + wheel around the pointer, not stored), on the chosen surround; images
  by hash, thumbnail first. Captions name only what path and dock do not.
- **A screenshot's size** is in CSS pixels. Its density is its width over its viewport's width when that
  is a whole number from 2 to 4 (a `deviceScaleFactor` of 2), else 1 (`features/review/model.ts`, which
  alone works it out; boards, a failed comparison's images and Before captures the same). 1:1, the zoom
  percent, Fit's limit, Swipe, Difference and the magnifier go by that size, and the whole image is what
  stands on the stage, so such a screenshot is sharp at its real size. Findings, pins and changed regions
  stay in the image's own pixels. Difference draws two densities over the same CSS pixels.
- **Top** (the same on both sides; `sides/ViewBar.tsx`): the path (home icon, project, version,
  while comparing "vs" and the earlier one, screen) and one pill: the Design / Implementation switch, the views,
  comments and findings, theme and Help. What a view or a side cannot open keeps its place, off,
  and says why.
- **Previous, place among all states, next** (`j`/`k`, arrows) stand at the foot of the left panel
  (`components/StateSteps.tsx`). **Approve** (`a`) stands at the foot of the right panel
  (`components/ApproveFoot.tsx`), replaced once approved by who and when, with **Undo** (an approval carried from an earlier design version
  adds that version, `v1 · unchanged`); only the
  newest revision can be approved. Where it is off, the reason stands above the button. Once an approval is saved, the view goes to the next row of the
  panel's list that still waits for one, as its filter and search leave it and round from the end
  (`components/approveNext.ts`): the next state on a screen, component or Stylesheet page on those.
  A state that cannot be approved, or is looked at on the parts that changed it, is passed over. With none left, or when the save
  fails, it stays. A held `a` or a double press approves once. A state whose approval holds although components or Stylesheet
  pages changed it says "Approved, changed by Button.", and its row "changed by Button". The keys work with both panels closed.
- **Side panel** (`ScreenPanel.tsx`): the theme row (none where the project has one theme), the [Screens line and its filter](#the-screens-line) (`l`: all, or else the open comments, or the fixes to check), screens (the
  design's where there is one, else from case ids; `screens.ts`) with their states, each with a
  status mark and open count (a row's status word is always whole: a long name is cut, and its label says all of
  it; what made a change, "by Button", is cut first); **Changed** ([below](#changed-since-the-version-before)) is the states whose
  screenshots differ from the revision before, by the [comparison](comparison.md); a line for comments on screens that are gone.
  It stays, theme row and all, while comparing with the design.
- **Comments** say "from v1" when made on an earlier version, with **See it as it was** beside it
  (the comment on that version's review; left out once its pictures are cleared) and **As it was**, closed
  at first, which opens a small picture of the screenshot as it was, then who and when. A line is added only when the screenshot is gone,
  or a fix did not change it.
- **Right panel** (`t`, `h`; open until closed, also while comparing with a revision or the design,
  where the pictures take the width it leaves, and Comments and Approve act on the newer version or
  the implementation; with the design, **Comments** lists both sides, [below](#design-and-implementation)): **Comments** (status line,
  the list, and folded at the end those whose screenshot is gone, with its picture behind **As it was**) and
  **Findings** (the case's facts, failed or missing shots, every finding; "Outlined on the
  screenshot" shows one). With them is the switch **Screen** or **State**, the same as a design's
  (`components/ScopeTabs.tsx`; `scope=screen`, State unless the link says). Screen lists the
  comments of every state of the screen, each naming its state, and every state's findings; the
  status line speaks for the whole screen, and the foot says "N of M states are approved" over
  [**Approve N states**](review.md#review-screen), which `a` presses too. A comment on another
  state is shown there with **Show <shot>**, or by its underlined state name. While comparing with the design the one pair of tabs
  governs both sides' comments, and the foot's screen approval covers the screenshots only. Gone
  screens' comments have their own view of the panel, without the tabs.
- **The row on view is kept in sight** (`components/useShowCurrent.ts`, under Screens, Flows,
  Components, Stylesheet and the screenshot Review's list). When the current row changes, by an
  approval, `j` and `k`, previous and next, a link or opening on it, or its section is opened, the
  panel's own list scrolls until the row is whole in view with a row's room beside it, once the list
  has come to rest. A row already in view does not move, the page and focus are left alone, and a
  refetch or a changed mark scrolls nothing. A key or reduced motion scrolls at once.
- **The panel's head**, the same on both sides and on components, Stylesheet pages and variants
  (`features/design/PanelTabs.tsx`, `styles/panel-head.css`): the tabs are words on a row with a line
  across the panel, the open one underlined; Export and × stay at its end, and the row stays while the
  panel scrolls. Findings shows 0 when nothing was found, – before a check and … while one runs. **Screen**/**State** is a
  small switch at the right end of the first line under them (status, "N resolved", the **Design**
  heading, a findings title, "Checking…", an error), which wraps beside it; with no such line the
  switch has the row to itself. It scrolls with the list. In Tab order it follows the tabs. A status
  that counts open comments says only "2 open comments" beside its dot; a screen reader also hears
  "Changes requested".
- **An approval that has ended** (`EndedApproval.tsx`), on a state's status line and in the foot of
  a component or Stylesheet page: **Approved at v25**, the version it was approved at, with who
  approved it and when behind its hover label (keyboard and screen readers have it too); under it
  **Changed since. Approve again.** A Viewer reads only "Changed since.", and where the versions
  could not be compared it says "Could not be compared." in its place. No files are named and there
  is no Undo. Only the first line shares the Screen/State switch's row.
- **Foot** (`ApproveFoot.tsx`): who approved and when stands above Approve; where a later comment
  ended the approval, "Approved by …, before a later comment" is directly above the button.
- **Dock** (`Dock.tsx`, one for Review and both comparisons): side panel, viewports and width,
  size and the scale in percent, surround, Focus and pin, **Compare**, then the variant if there is
  one. Compare (`components/CompareControl.tsx`) is one icon that, while comparing, is filled and
  grows into the ways (Beside, Alone, Swipe, Difference, Both skins or Opacity;
  `comparingDock.tsx`); pressing it again stops. No way shows beside it until something is
  compared. It starts the first there is of: the design, the version before, the board or the other
  theme (`b` steps through those two). A board or both themes already on the stage count as
  compared. With nothing to compare it is off and says why. What a comparison of revisions found is plain text in
  After's caption. Each has a hover label (on rest or focus, hoverable,
  Escape hides). Unpinned it hides until pointed at or focused; on touch the first tap only shows it.
- **Findings on the shot**: `finding=` is a stable key (rule, shot, selector, else the box on a
  16 px grid; nearest box within 16 px). Boxes are buttons opening the finding's details. A shot
  with run `evidence` shows baseline and **Actual · this run** (the changed regions are outlined on
  Actual only) in Beside, Alone, Swipe and Difference.
  A `known-issue` case with no shot is "Not captured".
- **Pins**: by click, or **Place pin** in the comment box (arrows 10 px, Shift 1 px in image
  pixels, Enter places, Escape returns; `pinPlace.ts`, `PinPlacer.tsx`; a message above the dock
  names the keys), in Beside and Alone only.
  Each saved comment's pin is a button ("Show comment N", every skin): it opens the comments
  panel on that comment, which takes focus, and the pin pulses once (`useCommentLinks.show`).
  A pin stands up and right of its point, its lower left edge touching it, kept on the picture.
- **Comment box**: 300 px wide, and what is wrong (a press with no element id, a failed save) is
  said under its title. On a design, one field names the element, its id in grey beside it, and opens the
  menu of the others; on a screenshot the pin itself shows the place, so the box says nothing of it.
  It is at the bottom middle until something is chosen. Then it stands 8 px from it
  (right, else left, above, below) between the top and bottom bars, clear of the side panels
  where a side allows, else over one; with no side free, in the corner farthest from the pressed
  point (`useBesideChosen.ts`, `place.ts`, shared with a finding's details). On a screenshot it
  keeps 60 px around the point clear; on a design, the element's box. It is drawn outside the
  stage, so it is above the side panels where it has to cover one.
  A screenshot's image that fails says so in its place, with **Retry**. A review that cannot be read
  is said in the middle of the Comments tab, and in a banner when the installation does not answer.
- **Accessibility**: opening another case is announced ("State 2 of 6: title"); Escape on a
  panel returns focus to its button. A five-step guide opens on the first Review in a browser
  and on `?`. It rings the part it explains and dims nothing; the open panel stays, so the picture keeps its size.
- **Keys**: `j`/`k`/arrows, `s`, `v`, `b`, `g`, `l`, `f`, `t`, `c`, `a`, `p`, `e`, `?`,
  `h` (findings), `d` (Inspect), `r` (Play), Escape, `1`–`3` (Review, Matrix, Checks), `0` (Fit), Shift+`0` (1:1), `+`/`=`/`-`. None act in a field, with Ctrl/⌘ or
  while a dialog is open. **Keyboard shortcuts** (Help menu; `components/shortcuts.ts`,
  `localStorage` `beetle-design.shortcuts`) turns each off or remaps it to a free letter; with
  single keys off, Alt+Shift+key works by `event.code`. **Show labels** (`beetle-design.labels`,
  `data-labels`) puts each icon's name under it, on a strip 24 px high and as wide as its bar, out
  from behind the top pill and the bottom bar. The bars keep their height and buttons widen to their
  names. A chosen one of a group fills its segment; a button alone keeps its circle. The stage and
  the right panel start lower, and a bar too wide for the window takes a second row.

## Window sizes

Below 768 px (`components/TooSmall.tsx`) the app shows only "Open this on a tablet or computer"
with **Copy link**; the page behind stays mounted. Sign-in, consent and the no-access page show at
any width. A [flow's address](designs.md#prototype) shows the prototype alone, filling the window,
with none of the app around it (`features/prototype/FlowScreen.tsx`); from 768 px it opens Play at
the flow's start instead. Other projects' phone designs and screenshots, and the Phone size, are unchanged.

At supported widths, a short window can result from increasing browser zoom. The comments
sheet shares the remaining height with the stage when the usual placement would hide it.
The comment composer scrolls internally. Resizing discards stale coordinates for an offscreen pin.

From 768 px, screens are arranged by their own width with CSS container queries, three ways: wide
(1240 px and more), medium (1000 to 1239 px: the right panel stands under the picture, the Matrix
stacks) and upright tablet (below 1000 px: the bottom bar wraps; while comparing or with variants
picked its groups stand closer, to keep one line). The limits are in
`components/arrangement.ts`; queries repeat the numbers.

## Matrix and Checks

- **Matrix** (`?view=matrix`, `review/matrix`): cases by section, a row per variant, skin ×
  viewport across; thumbnails at Fit or a step (rows just beyond the screen are loaded ahead,
  and the last 600 shown are held, `pictures.ts`), cropped or whole, marked for findings,
  unscanned and missing. A section's name opens Review on its first state. An ARIA grid windowed to the screen and the focused cell (20,000
  shots stay fast). The filter panel (always open; `/` focuses search) holds search, Show (all, problems only and a chip per problem
  kind), review state, skins, viewports, screens and **Changed since** (not shown with one
  revision, nor when Before is chosen and nothing changed), all in the link. Off, the group says
  how many shots changed since the previous revision, which it compares for that. A link that asks for Changed since where there is one revision says
  so in the grid's place. The chosen surround fills the window behind the bars and the panel.
  The toolbar, a floating bar, has Fit and steps (pinch steps too), Crop or Whole, magnifier (`z`), more viewports
  (`more=1`), surround and the bundle counts, which take a second row where the first is full.
  The bar is as tall as its rows and the grid starts right under it. Below
  1240 px the grid is stacked: each
  case's name and marks stand on their own lines above its pictures, each skin takes a line
  of its own, and Fit fills the width at 130 px high, so nothing
  scrolls sideways until a larger step is chosen.
- Both sides' Matrix use one filter panel and one set of tools (`sides/MatrixPanel.tsx`,
  `sides/MatrixBar.tsx`); Screens are chips on both. In a project with a design the implementation's
  grid takes the design's sizes, shapes and Fit (a size with no screenshot is an empty column, its
  chip off); the column, section and state names stand alike on both. A design's cell counts the
  findings of its own theme and size.
  A long name is cut inside its chip, so the panel never
  scrolls sideways; the hover label tells it whole while it is cut (`cutTip`).
- **Checks** (`?view=checks`; `features/checks`, `review/lists`): one list of problems
  ([below](#the-checks-list)). Scan findings (critical and serious are errors, moderate and minor
  warnings) and missing screenshots (broken; a state missing in every theme and size is one place).
  Under the list, folded: not scanned, changed in run,
  not captured, known issues, not in the case list, no board (only where the upload has design pictures or
  the case names one), no screenshot and not in the design. Where nothing was found but not every
  screenshot was scanned, the heading says that, never "No problems".
  `view=findings` and `view=coverage`, and `/design/findings` and `/design/coverage`, lead here; a
  `finding=` or `cell=` link opens its problem or screen.

### The Checks list

On a design, the panel's screens are inset rows, the chosen one ringed; a warning's word is amber as
its mark is; the severity filters show only where something was found; and while the checks run a
bar says how many states are opened, then how many combinations are checked. On a design, a screen
that does not open while states open is named under that bar, being retried or given up on, with
**Retry now** at its right. Under the list: what could be noted and is no problem, a fold each, its
lines links, then on a design the browser it was checked in.

Both sides draw `features/checks` (`ChecksView.tsx`; `problems.ts` is the shape) and give it their
screens, problems and how to show one, so switching sides moves no shared control. It stands in
Review's frame, three panels (below 1240 px the list stands over the problem):

- **Screens**: worst first by broken, errors, warnings, then in the product's order, with counts;
  those with nothing found are one fold. A screen not yet scanned or checked stays listed and says so.
- **The list**: each distinct problem once, however many states, themes and sizes it is in, with
  where it occurs, in three severities that are also filters: **Broken**, **Error**, **Warning**.
  Break UI's run button and progress are at its top.
- **The problem**: its picture with the part marked (the screenshot, or the live page drawn still),
  and at the foot, always in view, the place it is seen in (previous, next, or a menu of every place) and
  **Open in Review**.

A break's picture also carries the numbered marks of the other findings seen on the same page, the open one
lit; pressing one opens its finding, and no page is drawn again for the marks (`design/breakUi/breakShot.tsx`).
An unused component is drawn at its real size. On the implementation's side, choosing a screen with states that
were not scanned says so over the list, in place of the line under it.

The screen (`of=`), severity (`show=`) and problem (`problem=`) are in the link. There is no grid.

### Styles in use

A design's Checks has one more entry, above its screens (`page=styles`; `features/design/stylesInUse`). The board
takes the list's and the problem's place; choosing a value (`value=text:#555555`) opens the screens and states that
use it at the right (below 1240 px, under the board), each leading to Review on that state: rows of 36 px, a name
cut with a hover label telling it whole, states indented under their screen. In each kind tokens come first. The
"not a token" key shows only where some value is none. Review's link form marks
findings only, so no element is marked there.

**The reading.** No page is drawn for it: the check frame reads it in the run it already makes, at the widest size
with the screen's first content (`readsStyles`): everything of the first theme, and the colours and shadows of each
other theme. It is read from the computed styles of the elements a reader sees (`web/frame/checks/styles.ts`): each
value once, with how many elements have it, never one entry per element. Readings are kept apart from the check
results, each under a `u|` name (`readingStore.ts`), and only Checks asks for them: Review and the Matrix do not
download them. A state whose findings are kept and whose reading is not (checked in Review, say) is drawn again on
Checks, and what was found of it stands. Until every state is read, counts say "so far"; a state that did not load or
was not checked is said and not counted.

**The theme shown** is the link's `skin`, else the design's theme of the reader's own, else the first (`lookOf`).
Colours and shadows are that theme's; type, spacing and radius are the first theme's.

| Kind | Counted on |
| --- | --- |
| Text colour, size, family, weight, line height | An element with letters of its own, or a field |
| Background and border colour | Any element that paints one |
| Spacing | Padding, and gaps of a flex, grid or columns. Not margin, whose computed value hides `auto` |
| Radius, shadow | Any element that has one |

A value is a token's when a token computes to it (`styleTokens.ts`), and it is called by the token
only where a style writes that one for that property (`named-here.ts`, below), on one of the first
eight elements asked in a drawing, or in another state. A value a token gives and no style writes is shown as it is,
without the not-a-token mark, and counts as a token's for near twins. A length token named for spacing, radius or
font size counts for that alone; one of another name counts for any. A kind the design has no token of (often
weights and line heights) is not judged.

**Its warnings**, once for the design, under **Styles**:

- **Near twins** (listed as "… are near twins", opened as "… look the same" with the two colours touching): two
  colours of the same use (text, background or border) less than 0.02 apart in OKLab, about the
  least a person sees, and as see-through as each other. A pair of two tokens is the design's choice and is left.
  Judged in every theme; a pair is said once, for the theme shown if it has it.
- **A font** whose stack no token gives, where the design has font tokens.
- **Offsets** (`top`, `left`, …) on an element that is not positioned. One that any rule of the page positions, in
  another size, theme or state, is left out.

**Sizes** are the widths of the `@media` and `@container` rules in the style files and `<style>` elements, with the
rules under each; `min-width: 761px` and `max-width: 760px` are one.

## Design and implementation

`features/sides`. A project with a [design and screenshots](designs.md#design-and-implementation)
has a **Design | Implementation** icon switch before the view tabs. With one
side, the other is off and says why. The design is `/projects/{p}/design…`, the implementation
`/projects/{p}/review…`.

- Switching keeps the view and, in Review, the state, skin and viewport. `case=` also takes a
  design's `screen/state`; `wanted=<skin>,<viewport>` (the design's ids) names a combination that
  has no screenshot.
- The side panel, Matrix and Checks follow the design's screens on both sides and name what one
  lacks: "no screenshot", "not captured", "not in the design". Checks of the implementation
  lists them. Review's frame says it and links to the other side.
- `SidesProvider` reads `GET /sides`, then the design's version and the revision, and pairs them in
  the browser (`pairing.ts`); a project with one side asks only `/sides`. The implementation is held
  against the version the link names, else the one it was built from, else the newest named one, else
  the head; the design's head is not polled there.
- **Compare with design** (`?with=beside|alone|swipe|opacity`, `review/against`; a mode of Review,
  so its top bar, panels and dock are Review's; `b` changes the mode, Escape or the pressed icon
  stops) shows the live page and the screenshot at one scale, below 1240 px one above the other. The design's version is the one
  its upload says it was built from, else the one approved for the state, else the newest named, else the
  head (`version=`), drawn with the `ideal` profile. It can be changed in the design's caption and in
  the top bar, which reads the implementation's version, "vs", and `design v2`. **Alone** is the screenshot by itself. **Difference**
  is off: the design is a live page, so there are no pixels to compare. Opacity floats a
  slider between the Design and Implementation icons above its button (`OpacityRange`). A pair of
  pictures stands in the middle of the stage's height. The caption names the version built from, and a newer one
  approved since. Swipe is the one between two versions (`compare/SwipeHandle.tsx`): it drags from anywhere, the arrow
  keys move it, and its knob names both sides. There is no pixel verdict.
- **Comments** (`against/DesignTalking.tsx`). In Beside, and in any way of comparing where there is
  no screenshot, a press on the design's page comments on the design as in its own Review: the element
  pressed, the same comment box, saved at the version, screen, state, skin and viewport on view. A press
  on the screenshot, also in Alone, comments on the implementation as in Review. Each picture has its own
  open pins (resolved ones by the usual rule); a comment belongs to the picture it was
  pinned on. The Comments tab lists the state's comments of both under **Design** and **Implementation**
  (a heading only where that side has some), and its count, the top button's, the side panel's and its
  open-comments filter take both together; outside this comparison each side has only its own. A design pin
  opens its comment in that list. There is one comment box at a time, and pressing the other picture
  takes the unsent text with it. Each side keeps its own rules; a press that cannot comment (a Viewer)
  says why in the status line. Swipe and Opacity take no comments while there is a screenshot: Comment is
  off in the dock with the reason, and `c` says it. `c` comments on the screenshot, else on the design.
  Escape closes what is open over the comparison before it stops comparing; the design's comment box
  closes by its own Escape or Cancel.
- **Approve** (`against/useApproveBoth.ts`; the button and `a`) reads **Approve both** and approves the
  screenshots and the state of the design at the version on view. Where one side is approved already, or takes
  no approval (a draft or older design version, an older implementation), the button names the side it
  approves, "Approve design v24" or "Approve implementation", and the line above says how the other
  stands. It asks once about the open comments of the sides it covers. The design is saved first: when that is
  refused nothing is approved and the view stays. Once both are, the foot says "design v24 too" and **Undo**
  takes both back; an approval that could only be the implementation's says "implementation only".
  Outside this comparison Approve is that side's own.
- The state menu in the design's caption goes to another state on both sides, at the same skin and
  viewport, and writes nothing; one with no screenshot says "no screenshot". There, and for a
  skin and viewport that were not captured, the design stays drawn with its menu, and the
  screenshot's place says which it is, in every mode beside it.
  Previous, position and next (`j`/`k`, arrows) are Review's, through every state, and keep
  comparing.
- Pairs are by id only; nothing in the app sets or changes one. A case that matches no state says so
  with its id: in Compare in the design's place, on the Compare button, in Checks and in the
  design Review's frame.
- The caption keeps to one line: what does not fit is left out whole, the skin and viewport first,
  then built-from, then the revision.
- A link to an unbuilt state that names no skin or viewport draws the design's skin named like the
  app's theme and its viewport nearest the window's width when Compare opened.

## Designs (`features/design`)

A design project's card on [Home](#home-featureshome) requests a scaled PNG of the first
screen when visible (of the first sampled component's page where there is
[no screen](designs.md#a-design-without-screens)). The worker selects the desktop viewport and the app's theme when available.
Home needs no design files for the picture. Home, Matrix and Checks request private
images through the same [preview service](services.md). Cached previews can arrive
while another image is being drawn. A finding that needs a different scroll position
has its own picture and outline. The summary
supplies the caption when the card returns. A card opens `/projects/{p}/design`. People do not edit
a design (agents do, through the [API](designs.md#editing-api-agents)); they comment and decide in
Review. The link carries `version`, `profile`, `content`, `skin`, `vp`, `at` and each view's choices.

A version's files are kept by its id and never asked for again while something shows or compares
them. Design files expire after 45 seconds of inactivity and partial previews after 15 seconds.
The text of the last six versions read is kept longer (`design/missingFiles.ts`, 16 million characters at
most, a file they share counted once): one of them opens without a request, and another version is asked for by
what it does not share with the last. With nothing kept, a version read in the background waits for the one
being opened, so that the two do not share a slow line. A page opened anew starts from the version the
browser has whole in its cache; its id is kept as `beetle-design.whole-version.<project>`.
The app keeps at most two idle, previously observed heavy queries across design versions,
directions, previews and screenshot revisions. Coverage answers belong to their parsed design.
The browser retains result indexes for three inactive projects and protects pending reads and writes.
Break UI trims its in-memory run list to 200 entries when possible, keeping active jobs.

- **Matrix** (entry): a section per screen with its state rows, skins × viewports (Desktop,
  Tablet, Phone) across for one content profile. Each named [group](designs.md#groups-of-screens)
  of screens starts under its name, with a rule above every one but what opens the grid
  (`MatrixGroupHead.tsx`); screens without a group have no heading. At Fit the columns share the width in their
  viewports' shapes, and below 1240 px each skin takes a line; **Crop** or **Whole** says how a page
  stands in its cell, and the magnifier (`z`, ⌥) shows one cell's page at its own size, centred on the pointer, beside the cell, or
  under or over it where neither side has the room. Zoomed, each
  cell has its viewport's shape and the grid scrolls. A zoom is around the cell under the pointer.
  Headings, state rows and implementation-only cases share the [row window](#home-featureshome).
  Each mounted state names its screen even when the heading is outside the window.
  Resizing or zooming invalidates measured heights. Scroll geometry is read once per frame.
  Each Matrix cell owns one image. `matrixImages.ts` assigns sources to visible cells
  and removes them as they leave. The grid requests up to eight images at once
  (two on a small machine or touch-only device), starting near the middle and favouring the
  scroll direction. Widths round up in 128 px steps at up to twice the CSS width, capped at
  the original. The magnifier requests the original. Repeated movements faster than 2,500 px/s
  pause new requests. Returning to the same version restores scroll coordinates.
  Checks can show a saved screen with its finding outlined. Isolated components and
  custom Break UI fixtures still use live frames.
  A profile the screen does not claim is "Not
  claimed". Screen, skin and
  viewport chips filter; a cell or screen name opens Review. The filters are a panel at the left
  (search, all or problems only, review status, content, skins, viewports, screens). Fit, − and +, the surrounds and the counts are above the grid, and there
  is no dock. Each state's row says what the checks found in it (the Matrix checks
  nothing; the count shows only where this browser has a result for every size and skin of the
  state, from [Checks](#checks) or remembered), where it
  stands, its open comments and whether it does not load. Below 1240 px the counts above the grid
  are the screens and states alone.
- **Review** (`/design/screens/{screen}?state=&run=1`): one frame draws every state and screen
  stepped to, so a step is one drawing (`ReviewStage.tsx`). At the left (`s`; `components/ScreenTree`)
  the theme and content rows ([below](#content-and-conditions)), the
  [search and filter](#the-screens-line), and
  every screen with its states, status marks and open comment counts. Previous, place and next, at
  the foot of that panel, go through every state of every screen, or those the filter lists. Each approved state is marked approved, with its open
  comment count, and its screen only when every state is; one that does not load is not decided. The dock has the panel, sizes, zoom, surround, Focus (`f`) and Pin
  (`p`), Compare and the three [modes](#comment-inspect-and-play). With nothing to view it stays, dimmed
  and inert. A Viewer's Matrix says "Viewer · read only" at the end of the top bar. In Play, a
  press goes where the [interactions](designs.md#prototype) say; a state that opens an element draws it
  open, and Escape or a press outside goes back to the default state. While an agent holds a screen's lock, the dock ends with a
  pulsing mark and "{agent} editing", naming the screen when it is another one (read only).
  `?` opens the guide. Below 1240 px the right panel sits under the picture,
  starting below a desktop-shaped page at that width and keeping at least 260 px.
- **Comments** ([stored per item](designs.md#comments-and-decisions)): the right panel (`t`; its
  button counts the open ones) has the tabs Comments and Findings, each with its number as a badge, and is about the whole screen or the
  state on view, by its switch **Screen** or **State** (`scope=screen`; `useScope.tsx`). The counts, the
  lists and Approve follow the tab. State lists the comments made on the state on view or answered there by a
  fix, numbered as their pins are; one on a state the screen has no more is on its default state. Screen lists
  those of every state, each naming its state, with that state's numbers; its findings are Break UI's
  what the checks say of the screen as it is built (**Structure**, once each), and how many they found on
  each state; State has Break UI too, under its checks. A Structure finding is in no state's or picture's
  number or list (Review and Matrix); a variant, which has no Screen, lists it with its state. The page shows the pins of its own state on both. A component, a
  Stylesheet page and a variant have no such tabs. The selected one (`?comment=`) shows its element and tag, offset,
  screen file and the browser it was seen in. Each comment, here and in Review of screenshots, shows
  its [history](review.md#history), with **Reply** and, on a fixed one, Resolve and Reopen.
  A press on the live page pins the element under it (`c` offers the elements on
  screen as a list, the keyboard way; an empty list says both); pins follow the element through skins, viewports and content
  and are hidden in Inspect and Play. A pin sits on the top right corner of its element, half outside it and
  kept on the picture; more pins there stand to its left. A press on a list's row, or in one, pins to that
  [row](designs.md#list-rows), and the comment says which: "On Task row 3". A component placed twice
  outside a list pins to the nearest element whose id names it alone. A fixed comment shows the agent's
  note and version, with Resolve and Reopen. The review is read again when the [live stream](#live-updates) says, else every 5 s while the tab is visible.
- **Parts in words**: a comment, a finding, a problem in Checks and a break say which part they are
  on, "On the Mark done button" (`features/design/partName.ts`, the one place a part is named): its
  accessible name or own words, else what its content is called, then its kind. The id shows on
  hover and a press copies it (`components/PartName.tsx`). Names are read from the version's markup
  and fixtures and are not stored; a comment whose part is gone is named from the version it was made
  on. A part with nothing to say keeps its id. Screenshots have no parts to name.
- **Status and Approve**: the panel says the status of the state on view ([status](review.md#status)). **Approve** (`a`), at the panel's foot, approves that state on the version on screen, asking first ("Approve with 2 open comments?") when the state has comments
  open; **Undo** beside who and when, or `a` again, removes it. On the Screen tab it approves every state that still
  waits and loads, in one action, and always asks first (`useScreenApproval.ts`); it is undone state by state. No message pops up: the button says it,
  and a screen reader hears it. On a draft, an older version or a state that does not load it is
  disabled and says why. A draft or an older version is also said over the comments. A state that does
  not load says why in the page's place, with **Retry** when the page was drawn and failed.
  A Viewer has no write controls. When the state was approved at an earlier version and has changed
  since, the panel names the files.
- **Own comments**: Edit, Delete and Resolve on the reader's open ones; an Admin has Resolve on everyone's.
- **Resolved comments**, on designs, directions and screenshots, leave the list and fold at its end
  behind "N resolved". Their pins are on the picture only while the reader has the fold open, compares
  included. The fold is closed at first and keeps the reader's choice for the session (nothing stored). A
  resolved comment that a link names, or that is selected, opens it only while it is, and shows its own
  pin alone (`components/resolved.ts`). Resolving moves focus to the fold. Numbers never
  change, the Comments tab counts comments that are not resolved, and a list with only resolved ones
  says "No open comments."
- **Gone parts**: comments from earlier versions, on parts that are gone, that are not resolved fold
  away above the resolved ones. Comments on screens the version no longer has are behind a line at
  the foot of the states.
- **Comments from earlier versions**, still in place, moved or gone, say where they are from, with
  **See it as it was** beside it, and **As it was**, closed at first, which opens in the card a small
  still picture of that version with the part outlined, read only then. Each card stays open or
  closed while the panel is up. A card's first line is one row: a long "from …" is cut, told whole
  on its hover label.
  **Copy link** says "Link copied." above the bottom bar; where the clipboard refuses, the link is
  offered at the top right to copy by hand (`CopyCommentLink.tsx`).
  Visible historical comments ask the worker to locate the saved file, element ID and optional
  list row on the original version, state, profile, skin and viewport. The browser scales the
  outline with the image and revokes its object URL when the picture leaves. A
  direction's checkpoints have no names, and a comment on the Stylesheet has no picture.
- **Hand off vN** (`handoff/`), under a named version in the picker: a dialog with each screen's
  [status](designs.md#handoff) (an approved screen that changed later reads **Changed since approval**), what is still open, states that do not load, the **Notes for the builder** in one line
  (those of the chosen screens, or of all while none is chosen), the words for an agent, and
  **Download .zip**. **Include the N screens not approved** asks for `screens=all`. Every role has it.
  Above 600 px what follows the list has its heading beside it, so the dialog keeps its height.
- **Compare** (`?against=<version>`): from the dock's Compare, or "Compare v2 with v1" at the end of the picker
  (for the version on view, and also for a draft after the newest named one, "Compare v3 draft with v2"),
  the two versions live side by side, between Review's [screens list](#the-screens-line) and its right
  panel, 24 px apart. Each caption names its side and version (**Before · v1**), and After's ends with
  what the pages draw differently (**Changed · N regions**). The right
  panel has a third tab, **Changes** (`panel=changes`), only while comparing and on view when
  comparing starts, counting what its two lists hold. Comments and Findings are Review's, for the
  state on view, and the panel's foot approves it. A press on After, or `c`, comments as in Review: on the design, at the
  newer version and the state on view, whose pins stand on After. Before is only looked at, and
  Inspect and Play are off and say why. Below 1240 px the two pages stand one above the other, each as
  wide as the stage, which scrolls; a comment chosen in the list is scrolled to.
  Content offers the design's own alone: Break UI's sets and the conditions are not for two versions.
  **Looks different** stands first, then **Changed in the files**, which lists elements (from
  [`changes`](designs.md#editing-api-agents)), token values and files that concern the screen on
  view: all but other screens' own and components that neither version places on it, directly or
  through another. A flow that goes another way than before is listed there too, with both paths, also
  when it ends in the same place. **Show N on other screens** lists the rest too, and the tab does not count them. **Looks different** lists what
  the two pages on view draw differently, whatever changed it: size, place, colours, border, radius,
  text size and weight, shadow and opacity, the words shown (changed, added or removed; not hidden,
  see-through, cut-away or off-page text, `words-shown.ts`), and elements only one of them has. Left out is what only follows: an element moved by its parent or a neighbour, a text style
  taken from its parent.
  An element that only has another id, or has moved into a component, is matched with its earlier self
  (`pairing.ts`): first by id, then when each is the other's only match, with the same box (within 1 px),
  words, styles and fingerprint of what else it paints (`paint.ts`: pictures, a drawing's shapes,
  outlines, filters, generated content, field values and, where it has words, how they are set). Text
  colour, size and weight do not count on an element without words. What only one version has and paints
  nothing, such as a new wrapper, is left out, as is what is inside a drawing both show alike. Two that
  could each be the same one stay listed. A line, under both headings, calls its element by its name,
  else its component's, else its tag in plain words (`partName.ts`), never by its address. Rows out of
  view are not laid out (`content-visibility`); all of them stay in the page for the keyboard and a
  screen reader. Choosing a line (`sel`: a number in the files, `file#id` under Looks different; `j`/`k`
  step through both lists as they stand) outlines the element in both; one from the files also shows
  its screen and state. While the link names none, the first line that looks different is chosen once
  both pages are measured, and with none the first file change; a state picked in the screens list, or a comment, clears the
  choice. Escape, or the dock's Compare again, returns. The dock has
  the [ways of comparing](#ways-of-comparing-live-pages): Alone is After only, and Before is still
  drawn out of sight so that what looks different is measured.
- **Compare a component or a sheet**: the same two sides, with **Changes** as a third tab beside
  Uses and Comments, on view when comparing starts. It lists **Looks different** alone. The two
  boxes are as high as the taller drawing, not the stage: each shows that part of its page
  (`boxed`, `ComponentStage.tsx`). The two boards are matched kind by kind, by component and variant (`boardLooks.ts`): the board's own cells,
  headings and names are not counted, and each drawing is measured from its own corner, so a kind
  that only moved is not listed. On a sheet the lines stand under their component's name. A line
  outlines the element on both sides and scrolls the stage to it; `j` and `k` step through the lines
  in place of the panel's list. While the link names no `sel`, the first line of the component it
  names is chosen; else the first line, outlined without scrolling from that component.
- **Variants**: the dock's Compare again, [above](#compare-on-variants).
- **Findings** (the right panel's second tab; `?panel=checks`, `h`; its button counts what was found): what this browser found on
  the combination on view ([below](#checks)), by check, each finding outlined on the live page in
  its severity's colour. The selected one (`?finding=`) is scrolled to, outlined strongly and shows
  its severity, measurement, rule and file. The panel shares its place with Comments; `?panel=`
  is `comments`, `checks`, `changes` while comparing, or `none`. It also has [Break UI](#break-ui), and its count and the button's
  add Break UI's findings to the checks'.
- **Checks** (`/design/checks`): [the same list as the screenshots'](#the-checks-list). Each claimed
  combination is checked by the renderer. A successful draw also answers Coverage. While the renderer is busy the
  progress stays and the page asks again by itself ([busy and unavailable](services.md#busy-and-unavailable)).
  For missing load results, the worker expands a screen once per profile and checks each
  state's opening target in the expanded tree. A failed load prevents visual checks.
  The pass works in short batches and publishes its answers together, at most ten
  times a second, and a failure or the last answer at once (`useCoverage.tsx`); whether a
  combination loads is [kept](#kept-results), so a later visit draws nothing. A check's errors are errors, its warnings and notices
  warnings; a page that does not load is broken, with the reason; Break UI's **Broken** is broken,
  **Ugly** and **Fragile** warnings. What was not checked says so above the list, with **Check again**.
  Under the list, folded: sorted Break UI answers and not in the design.
- **Versions**: an address without `version` shows the newest named version, the head while none is
  named; every view of the design does, flows and Home's card included (`versions.ts`). So a
  reviewer opens on a version that can be decided on, and moves to the next one when it is named.
  The picker lists named versions and the head checkpoint ("v12 draft"; the status line says
  "v12 checkpoint 2"). Choosing the draft writes `version=draft`, which shows the head and follows it
  as it is saved; an id stays on that version. The newest named version can be approved also while a
  draft after it exists; one before it, or an earlier checkpoint, is read only, and a notice says so
  with **Show the latest** (`OlderVersion.tsx`); a comment fixed after the version on view has
  **See the fix**, which opens the draft when only that has the fix. The review's comments and
  standings are asked for at the version on screen. The head is asked again as the
  [live stream](#live-updates) says, else every 2 s while the tab is visible, and files only for a
  new version id. A row says "Live", "Approved by …" (a state's approval names it) or its author, and the date;
  the version's message is its hover label.
- **Invalid files**: `design.json`, `tokens.json`, `states.json`, `content.schema.json` or a
  fixture that fails its check is named on the page instead of a frame.
- Keys: `j`/`k` or arrows (state), `s`, `v`, `t`, `h`, `c`, `a`, `r`, `f`, `g`, `p`, `d`, `?`, `1`–`5`
  (views), `u`, `o`, `y`, `m` (in Play), Escape (Inspect, Play, the comment box, Compare, Focus).

### Comment, Inspect and Play

The bar's last group says what a press on the page does (`components/Modes.tsx`), on a design's
Review and on screenshots, where Inspect and Play are off and say why. Comparing versions,
Inspect and Play are off, and Comment works on After; a variant alone has no Inspect. With a [component](#components-in-review) or a
[Stylesheet page](#stylesheet) on the stage, Play is off and Inspect works.

- **Comment** (`c`, the default): a press pins a comment.
- **Inspect** (`d`, `?inspect=1`): the frame tells the part under the pointer and the one pressed,
  which the page outlines and names with its size; the chosen one's margin is shaded round it and its
  padding inside it, each side with its length (`InspectBands.tsx`), and with it, another under the
  pointer shows the distance between them, and the shading is left out while it does. The right panel shows its text, spacing, look, content, behaviour and,
  for a component, where it is used; values are named by the tokens that give them in the skin, and
  one no token gives says so. A value is called by a token only where the style writes that token for
  that property: for a moment the frame gives every token in question a value of its own, and
  the one read back off the element names it (`frame/named-here.ts`), so two equal tokens, or a line height
  of 1 beside a font-size token, are not mistaken. All of a page's values are asked in one go. A press on a line copies it. **Comment on this** pins a comment to it.
  Above the values is what the part does in [motion](#motion).
  The panel's **Part** list and the parts around it are the keyboard's way. Escape clears, then goes
  back to Comment. Nothing of it is stored. Inspect goes along to another screen, component or
  Stylesheet page, and the panel keeps its Approve.
- **Play** (`r`, `?run=1`): interacting only; the page works like the product, and no flow is chosen
  until one is, in the left panel. The caption adds "Interactive". Following a control changes what is
  on view, and the caption, the left list, the address and the right panel follow. Approve and `a` are for an
  [interaction](#interactions), never a state. Leaving Play stays on the place on view. A press on a control
  goes where the [interactions](designs.md#prototype) say, moving by the rule's motion; the address names
  the screen and state, so the browser's Back returns. A `back` target is the place before in this play,
  else the screen's default state. Comment and Inspect press as before; under Behaviour, Inspect says a
  control's **Press** name, then **Goes to** the place that answers it: one row where every
  [actor](designs.md#prototype) gets to the same place, else a row for each (**Owner goes to**). Such a row
  opens its place; "Back" and "Nothing answers it" open nothing.

#### Interactions

While Play is on with no flow, the Screens list is of interactions
(`features/design/{interactionItems,interactionRows,useInteractionList,useInteractionPlay}.ts`): every screen
that has an interaction, the one on view (or of the picked row) open, with up to three folds. **Inside** is a press that
stays on the screen, named by the press in words; **Exits** goes to another screen ("To Task detail", or
"Back" for a `back` rule); **Enters** is another screen's exit that arrives here ("From Task detail"). A fold
with nothing is not listed, and two rows of a fold with one name also say their press, which is cut before the name is. The list is made of
what [the installation found](designs.md#approving-interactions) a control for.

- A row has its mark (approved, "changed", open comments with their number, else not decided) and "tried" once
  it was played in this Play. The comments of an interaction are those made on a move of it.
- The section's count and the foot count each interaction once ("10 interactions", then "2 / 10" with one
  picked); the arrows, `j` and `k` step through them, and the search and filter work on the list.
- Picking an Inside or Exits row goes to a state the interaction starts in, one drawn for the actor viewed as
  and the screen's default state first, and rings its control, which is
  not pressed for the person. Picking an Enters row, or what happens by itself, is played. The row of what was
  really pressed becomes the picked one.
- Just after a press left a screen, the caption reads "Inbox → Task detail · <theme> · <size>" and Back reads
  "Back to Inbox".
- Approve approves the picked interaction and goes on to the next that waits; its open comments are asked
  about first. With nothing picked it is off: "Pick an interaction to approve."
- Until the picked interaction is made, the Motion tab shows its move as the rules give it: From, To and
  Duration, with nothing to replay. It keeps that card, with "Nothing moves on the page.", when the move moved
  nothing.

In a flow the Screens list is of states again, and the flow's steps are what is done ("Choose the task"), each
marked as its interaction is. Approve is for the interaction of the step just made or about to be made.
Above it (`features/design/useFlowApproval.ts`) stands how many of the flow's interactions and states wait, with
**Approve flow**, which asks once, saying how many of each and how many open comments stay open. When none waits
it says "Flow approved", with **Undo flow** for what the last such action approved in it; interactions approved
one at a time keep only their own Undo. A flow that cannot be walked, a version that takes no approval, a variant
and a Viewer have no such line; a state that does not load is left out, and the flow is then not approved.

Where the state on view waits and **Approve flow** would not approve it, as one the flow does not go through or any
outside a flow, the foot says so too (`features/design/useStateInPlay.ts`): "This state changed since v5" or "This
state is not approved", with **Approve state**. It asks about open comments as Approve does outside Play, and stays
on the state. What is below is then said to be the interaction's: **Approve interaction**, or "Interaction approved".

While Play is on, a bar floats above its button (`features/design/{usePlay,PlayControls}.ts*`,
[FloatingBar](#shared-look)) with:

- **Back** (`u`), to the last place of this play; off when there is none. **Restart** (`o`), to the
  link's flow's start, else to where this play started; off when already there.
- **View as**, a menu, only when the design names two or more
  [actors](designs.md#prototype) (`features/design/actors.ts`). The button says the chosen one, the
  first without a choice. The address keeps it (`as=<actor id>` beside `run=1`, also a flow's
  address; an unknown id is ignored) until Play is left. Choosing one starts the play again at that
  actor's start, with nothing to go back to. A press, or a flow's start, goes through the actor's
  `instead`; Back and a `back` target return to the places really shown. On a place that is neither
  the actor's start, in their `sees` nor a value of `instead`, the caption adds "Not drawn for <name>" after
  "Interactive" (on variants, after the variant's name), except on a place the flow being played leads to.
- **Full screen** (`m`): the page alone, at the viewport's size scaled to the window, with a pill of
  Back, Restart, the steps and Leave full screen. It is the app's own, not the browser's full screen.
- For a flow with [steps](designs.md#prototype), the step it is at, such as "2 of 3", and **Hint** (`n`); after
  the last a tick and **Done** (`features/design/{usePlayGuide,steps,PlayRings}.ts*`). The caption adds "Goal: <goal>"
  after "Interactive". The count follows the last step reached, and a flow with a step nobody can make has none; its
  step says "no way there". Steps made say "tried" unless approved: arriving at any later step moves it on, leaving the path or going
  back does not lower it, and Restart, choosing a flow or View as starts it again (Restart also at the start, once the
  count has moved). Hint is a switch: on, it stays on for the steps after, until it is switched off, the flow is done or Play is left. It rings the control that leads to the next step, as the actor would get there, scrolling to
  it where it is out of view; where the page has none, the one that leads back to the last step reached, else
  everything that can be pressed. The ring stays while the place does. A press that does nothing rings everything that
  can be pressed for 1.6 s. Nothing is blocked. The live frame says what can be pressed (`presses`, `nowhere`,
  `web/frame/{press,presses,play-protocol}.ts`), and the viewer draws the rings, without motion where reduced motion is
  asked for. A flow's address on a phone has the hint alone.
Escape leaves full screen, then closes what a press opened, then leaves Play.

#### Motion

In Play the right panel has a **Motion** tab beside Comments and Findings, on view when Play starts
(`features/design/{MotionPanel,MotionList,useMotion,motionRows,motionHere}.ts*`). It says "Nothing has
moved yet." until something moves, then lists what the last move moved: **Whole move** first (from,
to, how many parts, how long), then the page and each part, with property, duration, easing, delay
and what a reader who asks for reduced motion gets. A value is named by a `motion.` token the style writes;
one no token gives says **No token**. A move with nothing that moves empties the list.

A move between screens may move more than the page: each
[view transition name](https://developer.mozilla.org/en-US/docs/Web/CSS/view-transition-name) of the design is
one row, with all of its layers, called by the name in words ("Tool dock"). One that only the page before has is
leaving. What does not move is left out: keyframes that end where they began (also as `none` and an identity
transform, or a measured box off by a pixel or two), custom properties alone, and the browser's own cross-fade of
a part both pages have (`motion-{facts,moving,named}.ts`).

Above the list are Replay (`y` too, with the panel shut or not; Pause while it plays), repeat, the speed (1×, ½×,
¼×, which the next moves go at too) and a line to drag. The open row is what they play. Values are read only. A move between
screens is kept once it has ended, so that the line has it at once, until the pointer comes to rest on the page or
presses it (`frame/motion-{run,rest}.ts`). One that is gone, as after the frame is resized, is made again from the page before,
drawn at rest with its pictures, so that the first Replay looks as the later ones do (`frame/motion-play.ts`).

In Inspect the same tools and list are a **Motion** section above the chosen part's values: **On
hover**, **On press**, **On enter** (an `animation` the part has) and **On change** (a transition that
no `:hover` or `:active` rule sets off), where the design gives one. A press that no rule styles says
"not seen yet". **Page** in the Part list is the page itself, with the motions that lead to it, one
**From <screen>** for each motion a press arrives by, the rule's `move` or the design's own (`movesInto.ts`).

The facts come from the frame, which reads them from the Web Animations API
(`web/frame/motion*.ts`, messages in `motion-protocol.ts`): `motion` after a press or a load that
moved something, or in answer to `motion-of`; `motion-do` plays, pauses and seeks; `motion-at` says
where the line is, and the viewer draws it from there without rendering again. A move between
screens is a view transition, which would end with its motion: a paused animation keeps it, so that
the line can be dragged without the page before being drawn again. Using the page lets go of it
(that press does nothing else while the line holds the move part way). Nothing is polled and
nothing is done outside Play and Inspect. For a reader who asks for reduced motion nothing plays by
itself; the facts are the design's, and the tools still play when asked.

With the focus in the page, a plain press of a letter, digit, `?`, `/`, `+`, `=` or `-` is passed to
the viewer (`pressed`, `web/frame/play-protocol.ts`) and acts as the reader's shortcut would, by
their settings; not with Ctrl, ⌘ or Alt, held down, or typed in a field or editable text. Tab, Enter,
Space and the arrows stay the page's. Leaving Play gives the focus back to the viewer.

A comment started (`c` or the Comment button) right after a move stays on the paused page and keeps
the move: from, to and motion (`move`, [designs](designs.md#prototype)). The box and the card say it,
such as "Inbox to Task detail, slide left", with a button that shows the move again where the page
is live. Sending it leaves Play.

### Zoom

A pinch or Ctrl/⌘ + wheel zooms only the boards, never the browser page. The
point under the pointer stays there as far as the stage scrolls; a board smaller than its stage keeps
to the middle through the pinch.

On a desktop with a fine pointer and hover, the viewer takes the pointer over a live reading
board on the design stage, including Stylesheet pages, even after it settles. The browser can
decide on the first wheel event to magnify the whole window if a sandboxed frame takes that event.
The board wrapper therefore stays under the pointer through moves, clicks and plain scrolls
(`features/review/pinchShield.ts`, `styles/frame.css`). It passes a primary click to the frame
in the page's coordinates (`tapped`). It sends plain wheel movement there too (`pan`), from
the innermost scrolling element out to the page. The stage takes the remainder (`unscrolled`)
from the current drawing. Pins and controls above the frame take their own input. Keyboard focus
and the tab order are unchanged.

Play and Inspect need the frame's own pointer for hover and presses. As on other unshielded
surfaces, the viewer takes it temporarily for 1.5 s after a new drawing or resize
(`features/design/useSettling.ts`) and after a relayed pinch until the pointer moves.
A plain scroll releases this temporary shield.

The app (`app/App.tsx`) puts `features/review/PinchGuard.tsx` around
every workbench view: Review and Matrix on both sides, Checks, both Compares and their waiting and
message states. A screen only says, with `usePinch`, what a pinch over its boards zooms; elsewhere
(bars, panels, dialogs, a view with no boards) it does nothing. Ordinary pages keep the browser's
zoom: Home, Installation and the other pages outside the guard, sign-in wherever it appears
(`useBrowserZoom`) and the window too small for the app.

On Review, Compare, Compare with design, Compare on variants and the design's Matrix the rules are
Review's over screenshots: 10 to 800 % of the page's own size, around the pointer, not stored, with
`+`/`=`/`-`, `0` (Fit) and Shift+`0` (1:1).

**Boards stand in the middle** of the stage in the design's Review and the implementation's, whatever
their size. One smaller than the stage is centred both ways. One larger opens with its middle in the
stage's middle and scrolls to every edge; a chosen size, the buttons and the keys keep it so and grow
it evenly from there (`features/review/useMiddle.ts`). Once the reader scrolls, pinches (which keeps
the point under the pointer) or follows a link to an element, the stage stays where that left it until
a size is chosen again or another screen is opened. A long sheet of components at Fit is read from its
top. The Matrix is a list and is not centred.

Fit, Width and 1:1 scale the pages alone: the surround
and the bars stay as they are. A zoomed stage scrolls; over a live page a two-finger scroll moves the
page first and then the stage. The docks have Fit, Width, 1:1 and the percentage, which is the scale
drawn; the Matrix has Fit, − and +, its cells 150 px high at Fit. The screenshots' Matrix steps
through its thumbnail sizes.

On variants every page shares one scale. Fit is the board's own layout; zoomed, each column is as
wide as its page is drawn (no narrower than 240 px, so that its heading reads) and the stage scrolls
both ways.

**A magnified page can be pinched back.** The browser can still have magnified the workbench, from
a pinch on an ordinary page before an in-app move here, or one made while a view was loading. While
it has (`visualViewport.scale` above 1.01), a pinch out, or Ctrl + wheel out, is the browser's
wherever the pointer is: it is not cancelled and no board moves, also for what is left of that pinch
once the page is back at 1. A pinch in still zooms the board. A live frame cannot see the viewport,
so the viewer tells it (`magnified`, `useMagnified.ts`); thumbnails take no pointer and are not
told. Safari's gestures follow the same rule by their `scale`, below 1 being out.

A live page that takes the pointer cancels a pinch itself and tells the viewer the delta and the
point (`wheel`, or Safari's `gesture`, [the frame](#the-frame-webframe)); the viewer hears it only from
its own frame, bounded, and treats it as its own (`usePinch.ts`).

### Ways of comparing live pages

Compare with an earlier version and Compare on variants have screenshot Review's tray beside the
Compare button, with its icons, names, order and `b`: **Beside**, **Alone**, **Swipe** and
**Difference** (there is no Both skins). The link keeps the choice (`way=swipe`, `diff` or, between
versions, `alone`; on variants Alone is `one=1`).

Swipe and Difference lay one live page over another in one page area at one scale
(`features/design/LiveOverlay.tsx`): After over Before between versions, and on variants the one in
focus over today's design (with today's design in focus, the first shown; with none, off with the
reason). Swipe has Review's handle and its keys (`review/compare/SwipeHandle.tsx`); the earlier side
is on its left. Difference shows After, and over it the two pages blended, of which only what differs shows, in
red (`--color-fail`). Once both are measured and something differs, After turns grey and faint, so
that the marks are the only colour; where nothing differs it stays as it is. It takes a third frame. Neither page takes the pointer or scrolls, so Comment is off as well as
Inspect and Play. Between versions it says to use Beside or Alone, and no pins show; the box of a
comment begun closes, and is back at its place, empty, with one of those.

### Compare on variants

`features/directions`; the data is [designs](designs.md#directions). People read **variant** where
the API, the CLI, MCP and links say direction. Compare in a design's Review offers what to hold the
screen against (`features/design/CompareButton.tsx`): the earlier named version, the implementation
(its Review with Compare with design) and, once the design has had a variant, **Variants**.

The dock is Review's, with its surround, Focus and pin, the [ways of
comparing](#ways-of-comparing-live-pages) and [zoom](#zoom); below 1240 px the picks are said
shortly, so that it stays one line.

With variants (`/design/screens/{screen}?compare=variants`, then `direction=` for the one in focus,
`today` for the design itself, `one=1` for it alone, `state`, `skin`, `vp`, `profile`, `panel`,
`comment`) today's design and the open variants that look different in the state on view stand side
by side, two across (four at a phone size), each live at the same screen, state, skin and size
([which those are](#what-differs)). Below 1240 px they scroll above the right panel, two across, one
where a page of two would be under about 300 px. A link with `direction=` alone opens the same. Today's
design is the head, whatever `version` says, and picks are used onto it.

- The left panel is Review's: Theme, Content, the [Screens line](#the-screens-line), whose filter
  here offers **All** and **Changed**, the screens and states, previous and next. The states are those of today's design and of every open variant.
  **Changed** (on at first) lists the states at least one variant [changes](#what-differs), each saying
  which ("2 variants" when more than one), and previous and next go through them. A screen says how
  many open variants change it ("3 variants"), in Review too, not counting one found to change
  nothing that is seen there.
- Compare on variants, from the Compare menu, keeps the state on view unless it knows that no variant
  changes it and another of the screen's that one does; it then opens there. A link that names a state
  opens that state.
- Each has its name, sentence, comment count for the screen (which puts it in focus) and, for a
  project Admin, **Pick** where it changes the screen. **Open**, or a press on its page or name, shows it alone,
  with **All variants** to go back. A variant without the screen on view says so, with **Open all screens**,
  which shows it alone. A press on a page comments only there, or beside the others once
  `c` has started a comment on the one in focus.
- The right panel is Review's Comments and Findings for the one in focus, on this screen. Its foot
  Approve is off there: a screen is approved in Review.
- Alone, a variant also has **Close** (Admins).
- Play (`r`, or the bar's button, whose title names what it plays) plays the one in focus, today's
  design included. From all of them it opens that one alone (`one=1&run=1&back=all`), and leaving
  Play goes back to all. In Swipe and Difference it is off. Its links, the bar's
  [Play controls](#comment-inspect-and-play) and comments on a move work there as in Review. With no
  flow running the left panel lists the [interactions](#interactions) of the one played, by its own
  files and comments, with Review's rows, folds, filter, search and previous and next. A variant is
  not approved: its rows have no approval mark, the filter offers only **Open comments** and
  **Fixed, check it**, and the foot's Approve stays off.
- **Picks** (`usePicks.ts`): one variant per screen; a screen without one keeps today's design. They
  are kept in this browser per design until used or removed, and one whose variant is closed, or no
  longer changes the screen, is left out. A picked screen has a tick in the left panel, and the
  bottom bar says "N picked" (a menu that removes one) beside **Make next version**.
- **Make next version** first asks what the picks would do (`dryRun`), then confirms: the version's
  name, each screen and its variant, the screens that keep today's layout, shared files that also
  change screens nobody picked, and that every open variant closes. It sends the heads the person
  was looking at and opens the design's new version. A refusal keeps the dialog open: picks that
  change one file differently; files changed on both sides, with a sentence for an agent to copy; a
  result that would not be valid; or a head that moved.
- <a id="what-differs"></a>**What differs** (`useVariantsChanged.ts`): a variant changes a state that
  it draws differently from the version it began from (`from`), found as
  [Changed](#changed-since-the-version-before) is. The installation lists the screens a variant makes
  of something else than in that version ([differs](designs.md#directions)); the worker compares their
  states and keeps what it finds. That version's
  side of a state is drawn once for all the variants that began there. A state only one of the two
  has differs without drawing. A screen or state that only today's design added, removed or changed
  since a variant began is not the variant's: it is not listed or counted, and the variant is not
  drawn there; one both changed is. A variant still being compared is drawn; one that does not change
  the state is not, and stands by name under the pages ("Same here:", a press shows it alone). Where
  today's design has moved on since it began, so that it may not look like today's, the line reads
  "Not changed here:" (and "Not changed here" for "Looks the same here" on its page). It stays on the
  board once the reader has pressed or commented on it there, or a comment's link names it. Where no
  variant changes the state, today's design stands with "No variant changes this state" and the way
  to the first that one does.
- <a id="variants-of-a-part"></a>**Components and Stylesheet pages** (`PartVariants.tsx`, `PartBoard.tsx`). The left panel
  lists **Components** and **Stylesheet** after Screens, as Review's does, with the parts of today's design and
  of every open variant; one that variants change says how many ("2 variants"), and **Changed**, the search,
  previous, next, `j` and `k` cover them too. Going between a screen and a part (`component=` or `style=`)
  keeps Compare and the variant in focus. With a part in the link, today's and each open variant that changes
  it stand side by side as variants of a screen do, each drawn as on the part's own page, in the theme and
  size chosen: name, sentence, comment count, **Open**, "Same here:", **All variants**, Close (Admins, alone),
  Closed N. A component takes a press on its box as a screen does; a sheet and a Stylesheet page scroll, and
  open by name or **Open**. A column whose design lacks the part says so ("Not in Logo A"). Where no variant
  changes it, "No variant changes this component" (or page) leads to the first part or screen that one does.
  A variant changes a part when it differs from the version it began from, by what
  [Changed](#changed-since-the-version-before) counts, worked out in the browser (`parts.ts`): a component's
  own file or one it places, not shared styles or tokens; a page's items, which are marked with the page's dot.
  **Swipe** and **Difference** are for a single component; a sheet and a Stylesheet page are beside or alone.
  Inspect and Play are off.
- Comments on a part in a variant's column are that variant's (`direction` with `component` or `style`), and a
  comment's link opens the variant.
- **Use** (project Admins; on a part a variant changes, which has no pick since screens share it)
  takes the whole variant (`POST …/directions/{d}/use`). It first asks, naming the next version, the screens,
  components and pages changed (counted beyond four) and that the other open variants close; a refusal stays in
  the dialog as the picks' does (`MakeDialog.tsx`). The new version then opens on the same part.
- **Closed N** lists used and closed ones, with Show and, for Admins, Remove. One shown this way is
  read only.
- The old `/design/directions?screen=&talk=` opens the same screen with `talk=`'s variant in focus,
  without a screen on the first one that differs.
- One poll of the list (every 10 s where only the count is said); a variant's files are read again
  only when its head changes. Only the columns near the window are drawn. While any variant's files are
  read for the first time, a banner says "Opening the variants".

### The frame (`web/frame`)

Every page is `<iframe sandbox="allow-scripts">` (opaque origin, no cookies) on
`/frame/index.<hash>.html`, whose runtime is its only script, inline: the build (`vite.config.ts`) bundles
`frame/runtime.ts` into the page, so the frame requests nothing (an opaque origin sends no cookie,
so a sign-in proxy in front would refuse any request it made). `<hash>` is 12 hex characters of
the page's own SHA-256, compiled into the app (`features/design/frames.ts`), so the browser keeps
the page and a new cell asks the server nothing. A tab left open across an upgrade names a page the
server no longer has, and draws again after a reload. In development the dev server serves
`/frame/index.html` as a module instead. A Compare picture, the design beside a screenshot and a preview's `bare=1` page are
drawn `still`: finite animations are shown ended, endless ones held where they begin, and there are
no transitions (`still.ts`). The check page holds them the same way before it reads the page, so
Checks and Break UI judge the end state. Inspect's Behaviour rows name a part's motion. Review and the preview move, except for a reader who asks
for reduced motion: the live page and the preview then run no animation or transition, whatever the
design's CSS says (a first-declared layer of `!important` rules, `calm()`; what a `style` attribute
declares is held as it starts). Play and Inspect turn those rules off and end what starts once its
[motion](#motion) is read. The check page has no such rules, so that the speeds it reads are
the design's. The viewer posts files,
skin, state and profile (`protocol.ts`, checked on both sides, only from the frame's own window).
A `load` carries the screen, its content and what is opened. Styles, components, tokens and schema go
with the first `load` of a design version under a number (`shared`), and later loads name the number
(`features/design/sharing.ts`). A frame that does not hold it, because its page is new, draws nothing,
answers `unshared` and is sent them again. The frame parses its styles again only when they change.

A frame keeps its own copy of what it is sent, so one that takes no pointer (`inert`: the design beside a
screenshot) is sent only what its screen can use
(`features/design/fitted.ts`): the components its markup places, nested ones too; the style rules
that can apply, as written (a rule is left out only when every selector of it names a class or id
that markup does not have; nested rules and every other at-rule stay); and the schema's defaults for
the keys bound there. Only the top-level fixture branches read by those keys travel with
the thumbnail, preserving entire lists and nested objects. Active payloads can reuse the
prepared inputs. Each version retains just the most recent screen for reuse between cells.
The runtime adds no class or id to a design. Any such change must also update `fitted.ts`.
Review, Compare, the checks and Break UI get the whole design. A load that draws nothing new is told
by comparing its parts (`sameDrawing`), not by keeping it as text.

When a `load` differs from the page on screen only in text a `data-text`, or a text field's `data-v`,
shows, the frame changes that text where it is (`patch.ts`). It draws the whole page again when anything
else differs: the screen, skin or version, the state where the page shows by state, a list or its rows, `data-when` (the state is sent
only to a design that shows by state), `data-bind-*`, a text
inside a `select`, any other kind of field, a key that is gone. It also does so when the page is no
longer as it was drawn (clicked, typed in, focused or scrolled) or anything on it animates.

A screen [kept as a folder](designs.md#screens-as-folders) is sent as its state's own page and
content (`features/design/folders.ts`), so parts another state shows are never built. States that show
the same parts have the same page, and going between them is such a change of text.

A frame that draws a thumbnail takes the page it replaces apart, element by element, so that whatever
in the browser still holds one of them does not keep the whole page.

A thumbnail (`still`, with no Run mode, pin, Inspect or conditions) is the exception for state,
what is opened and theme: with the same content, what the drawing did for its state (`data-when`,
`data-mark-*`, what it opened) is undone and done for the other, and the skin is set, without drawing
anew. It draws the whole page where a `data-bind-*` writes what a mark does, where the page lacks
what the state opens, or after the page was used or scrolled.

The runtime writes token custom properties, expands each `<ui-name>` and fills its `<slot>`s (`expand.ts`,
marking each element with its component file and the `data` it reads under; a component's source is
parsed once, for every use of it and every drawing, `parsed.ts`, which the viewer's own readers share), attaches each
component's own style scoped to it (`scoped.ts`, [components](designs.md#components)), binds content keys (a list draws at most 1000 rows, `ROWS_MAX`; a longer one does not load), opens the state's element and answers `ready`, `result`,
`opened`, `rects`, `elements`, `picked` (a press, when the viewer asks for pins), Inspect's `pointed`,
`escaped`, `parts` and `detailed` (`parts-protocol.ts` and `inspect.ts`: a load with `inspect` makes a
press do nothing but tell), `wheel` and
`gesture` (a pinch, [above](#zoom)), `acted` (a press, scroll or key in it) and `moved`
(scrolled or resized, so rects are asked again); `reveal` scrolls to an element. The live frame's
`rects` also say, as `seen`, what is left of an element that an ancestor cuts by its overflow
(`visible.ts`). The worker's `focus` says the same, after it has scrolled, in a saved picture's
marks. Outlines (comments, Compare, Checks, Break UI, Inspect, and those on saved pictures) are
drawn round that part, and not at all where nothing is left; Inspect's margin and padding are cut
on the sides where the element is, though not by a box that cuts only the margin. Pins, numbers,
names, sizes and Inspect's distances stay with the whole element. Marks saved without `seen` are
outlined whole. It removes `script`, `iframe`,
`meta`, `link`, `base` and similar from a design and follows no link. `measure` answers `measured`: up to
2000 drawn elements with their boxes, styles and a fingerprint of their words, which Compare matches by file (a component's too), `data-id` and copy
(`differences.ts`); an endless animation is measured where it begins.

### The preview (`web/preview`)

A handoff's `preview.html` ([designs](designs.md#handoff)) is not a page of the app: the build writes `dist/preview.html` (`build/preview.ts`)
with places for a title and data, and the backend fills them. It draws with the frame's own `render`, but not its
messages: a page opened from disk has no origin to name, so page and frame know each other by window. The design is in an
`<iframe sandbox="allow-scripts" srcdoc>`; with `bare=1` it is the page itself. The policy is in a `<meta>` and holds for the frame too:
only its two scripts, by hash, and no request. `address.ts` reads and writes what is shown, `controls.ts` draws the lists, `bare.ts` the page
alone. Its colours are tokens of its own (`page.css`), as it cannot load the app's.

### Background rendering

The [worker](services.md#comparison-worker) serialises drawing and measurement in one
sandbox. Review keeps its interactive frame. The viewer requests missing results by
screen, state, profile, theme and viewport. Review waits for a second of stillness when
stepping between states. Checks groups outstanding requests by viewport.

### Checks

Besides the screens' states, each component with a sample is checked on its own page, in every theme, viewport of the
design and content, as a screen of one state that only the checks see (`boards.ts`, `sampleBoards.ts`). A finding there
is said once for a component and option ("Button · Outline"), in Checks and in `design checks`. Text, contrast,
accessibility and token findings apply; the structure, sideways scrolling, cut off and overlap findings and the rules
about an element's required parent (`aria-required-parent`, `listitem`, `dlitem`) do not, as the page is not a screen's
layout.

For comparisons and Checks the worker binds the whole inert template, then reduces inactive
`data-when` branches before inserting them in the live document (`frame/state-page.ts`).
It compiles dependencies from all themes and media rules for the version. A branch keeps
the paths to possible `:has()` matches and the opening target. ID targets, form controls
and resources stay intact. Unsupported dependencies, embedded styles and special viewing
conditions keep the full drawing. The worker never patches another state onto a reduced
drawing. Live Review, separate preview requests and Break UI fixtures use full pages.

The worker indexes the first expanded page while counting its size. It keeps outer list
templates separately from the page it clones, so an empty list needs no temporary row copies.
The row binder fills nested lists and assigns IDs on each drawing. The index covers only
elements outside those rows, including the list containers themselves.

Visibility checks walk past branches whose root has both `hidden` and inline
`display: none !important`. This keeps the full tree available for selectors, references
and validation. Layout checks omit SVG descendants while the motion check includes them.

The worker keeps at most two live drawings for comparison, one per version. Each
frame can reuse its immutable component dictionary’s ordered component sheets (`frame/scoped.ts`). Their weak
keys allow the sheets to be released with the dictionary. A cloned template and a new list
row use the same binding attribute filter. The worker returns [page load timings](services.md#where-a-job-spends-its-time)
alongside the drawing result. The viewer does not collect them.

The worker bundles axe-core with its licence notice. Checks draws its own page after comparison or
on request. Checks and Styles in use share this drawing. The first theme gets full checks at each size. Other themes get colour checks
at the widest size. The first profile at that size also supplies Styles in use. For the
Break UI profile, a full check also supplies baseline findings and visible field geometry.
The reports share a measurement pass (`checks/measures.ts`). A fixture or condition change
requires another drawing.
Before it measures, a look waits up to 3 s for the fonts the page uses. Results are
[kept](#kept-results) on the installation. Findings never hold back
a decision. The browser and system are named beside the results (`app/browser.ts`, from the User-Agent; the parser
is `contracts/src/browser.ts`, shared with sessions), because fonts and engines lay a page out differently; a comment and a
sorted break keep the name.

Checks collects selectors inside `:has()` while reading the same CSS rules for the comparison
box test. It uses that test before temporarily removing hidden content to avoid resolving styles for known
hidden elements. It reads computed display for uncertain cases such as possible `display: contents`
wrappers, and checks each hidden root directly after removing descendants.

axe reads every element, those in a `display: none` part too, so what is in those parts is taken out
while it runs and the same nodes are put back after (`checks/hiddenParts.ts`). Hidden roots
stay. For `:has(> ul)` only lists directly under a hidden root need to stay for that selector.
For a simple tag in a descendant query such as `:has(svg)`, one match per hidden
root preserves the answer for the root and all its ancestors. Complex matches
and referenced elements still stay. Simple sibling selectors cannot reach into a hidden root. A sibling's direct child can, so
the worker keeps matching children. More complex relationships keep matches throughout the
tree. Parsed relative selectors are reused while the CSS rule and its selector text stay the
same. The worker indexes visibility rules, media queries and keyframes once per
stylesheet in `checks/sheetIndex.ts`. Replacing the sheet gives it a fresh index.
Each drawing resolves its own elements, evaluates media queries at the current
viewport and runs axe again. The worker plans
hidden edits before taking layout snapshots. When there are no edits it audits the
intact page directly. It uses axe's element references for findings and nearby
targets while the audit layout is still in place.

The worker also keeps what is named from outside, a label of a shown control, a
repeated id, media, styles and a drawing's definitions. What is shown is read before and after. Where
a box or a style differs, a hidden part comes to show or a transition starts, axe reads the whole page.

| Check | Finds |
| --- | --- |
| Accessibility | axe-core's WCAG 2.2 A and AA rules, contrast included; a target is not measured against what it scrolls under, such as a list's foot, and one at least 24 × 24 px that only a popup makes smaller is not reported: a layer out of the flow with a menu's, listbox's, dialog's, tooltip's or popover's role, or a surface out of the flow that holds several controls. On a component's own page a part is not asked for the menu, list or tabs around it. A finding on one row of a list marks that row |
| Formatting | Text or a field with `NaN`, `undefined`, `null`, `[object …]`, `Infinity`, `Invalid Date` or `{{…}}`, except in `code`, `pre`, `kbd` and `samp` |
| Status tones | An element with `data-tone="x"` that paints with none of the tokens `color.x`, `color.x-*`, itself or in its parts, or a tone without tokens |
| Token drift | A colour, font size, radius, spacing, motion speed or easing that no token of the skin gives, judged where it is set; times and easings only on what moves |
| Reduced motion | What still slides, scales, turns or scrolls smoothly for a reader who asks for less motion: a motion, a transition that names a moving property, or `scroll-behavior: smooth`. One line for each, however many elements have it. Fades and colours are not reported, nor `transition: all`, whose changes cannot be seen. A page cannot turn the setting on, so the design's `prefers-reduced-motion` queries are answered as on while the styles are read (`checks/reduced.ts`) |
| Overflow | The page scrolls sideways (names what reaches past the edge, or whose text does), or an element scrolls both down and sideways |
| Clipping | Text partly hidden by a box around it, with no ellipsis or line limit (text hidden whole, or reached by scrolling, is not reported); letters whose ink is cut at the top or bottom by more than a pixel (measured from the font's glyphs, so a tight line height counts only when the letters really reach); text that spills out of its box or the one around it, when that is drawn (a background, or borders on two sides) |
| Structure | How much a state builds, and pictures loaded unseen (below) |
| Overlap | Text or a control over another, when neither is positioned or moved, pulled that far by a negative margin (on that side, no deeper) or placed in grid cells they share; what a closed `<details>` holds is not seen, by this check or the others |

- Review checks the combination on view. Checks, while open, checks every
  combination that loads: at each viewport in the first skin, and colours only (contrast, tones,
  colour tokens) in each other skin at the widest viewport.
- The warnings of kind **Components** are read from the files, not the page
  (`componentProblems.ts`), a turn of about 30 ms at a time after the page has drawn. None stops an
  approval, and a design need not have none.
  - A component no screen uses, listed under a **Components** row.
  - A screen's markup that copies a component instead of using it. A copy is said only where the
    elements, their classes and their order are the template's, the template's outermost element has
    a class, it has at least three elements or is a control, it has no slot, and no second component
    fits.
- The warnings of kind **Structure** are only what web standards or widely used tools advise against. Each names its source, and one without a public source is not added: how we like
  to lay out files is said as [suggestions](design-structure.md#suggestions), never as a warning. None stops
  an approval or a save.

  | Warning | Source |
  | --- | --- |
  | More than 1,400 elements on the page | [Lighthouse, DOM size](https://developer.chrome.com/docs/lighthouse/performance/dom-size) |
  | A picture loaded while hidden, without `loading="lazy"` | [web.dev, lazy loading](https://web.dev/articles/browser-level-image-lazy-loading) |
  | An `img` without `width` and `height`, unless a style gives it a ratio or both sizes | [web.dev, layout shift](https://web.dev/articles/optimize-cls) |
  | A `data:` picture over 4 KB, the size to which build tools such as Vite paste pictures by themselves | [web.dev, data URLs](https://web.dev/articles/optimize-lcp) |
  | A transition or motion of positions or sizes | [web.dev, animations](https://web.dev/articles/animations-guide) |
  | A rule that matches nothing | [Lighthouse, unused CSS](https://developer.chrome.com/docs/lighthouse/performance/unused-css-rules) |
  | `!important`, except where it stops motion under `prefers-reduced-motion` | [Stylelint](https://stylelint.io/user-guide/rules/declaration-no-important/) |
  | A rule written twice, word for word | [Stylelint](https://stylelint.io/user-guide/rules/no-duplicate-selectors/) |
  | A `style` attribute | [MDN, Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/style-src): a strict policy blocks it |

  - The first three are measured on the drawing, in each state (`frame/checks/built.ts`), one for a rule and a
    screen, told by the state that has the most. What the worker left out of its smaller page is counted in
    (`spared` in `state-page.ts`), so the numbers are those of the page a browser gets. A picture is judged by
    the `loading` the design writes: those the frame fetches to measure them stay lazy to the check
    (`frame/fetched.ts`).
  - The others are read from the files as saved (`features/design/structure/`), one for a rule and a file, with
    its first 6 lines and a link to the source. At most 20 files of each are listed, with a line counting the rest.
  - "Matches nothing" is said only when a class, or a tag with its classes, is on no element the rule could
    style. States, attributes and how elements stand to each other are not judged, so some dead
    rules are not found. A component's `<style>` is asked of its own file's elements; one in a screen's file, of
    the screen's files and every component, pattern and layout they place.
  - The files are read once for a version, in the browser, in the same turns as Components. The drawing's
    part is one walk of the page in each full check.
- One line per rule and element of a screen; a value no token gives is one line for all its
  elements. An element without a `data-id` counts for the nearest one around it.
- A tab in the background waits. A check that does not answer in 30 s is "not checked" with **Check again**, never clean.

### Content and conditions

Every live screen in the design's Review and in a direction's can be looked at with other content.
The side panel's content row (`breakUi/ContentSelect.tsx`) opens **Content**, one flat menu: the
design's profiles, then under **Break UI** **Worst case**, **Empty**, **One** and **Many**
(`?content=worst|empty|one|many`), made from the chosen profile's fixture (for a screen kept as a
folder, from the state's content)
([sets](designs.md#content-kinds-and-sets)) without running anything (a content of the design's own,
other than its first, with one of these names is listed once, in that set's place, and drawn from the
design), and after a line **Text at
200 %** (at the [project's largest text](#project-settings-featuresproject-settings): 130 or 150 % where set so, none at
100 %), **Right to left** (when `design.json` says `rtl`) and **320 px**, which can be on together
(`?at=text200,rtl,320`, or `text130`, `text150`; a link naming another size than the project's ignores it;
`link.ts`). 320 px draws the screen as tall as the narrowest viewport is for
its width. `profile` stays the design's own. The caption names the set and the conditions. Picking a size in the dock clears the three conditions; a
condition turned on after that is shown at that size.

`content` and `at` are kept from screen to screen and view to view. Matrix and Compare do not use
them. An old `?try=` link opens the screen as designed.

### Break UI

`features/design/breaking` has the values, the findings (`findings.ts`) and [the run](#the-run) behind
`store.ts`; `features/design/breakUi` has its screens. It is the design's own: a direction has none.

- **In Findings**, on **Screen** and, under the checks, on **State**: "11 fields, not tried yet" with
  **Break it**; while it runs, the fields done, how many are broken so far, a bar, **Stop** and the
  findings found so far, **still measuring** where they are (see [the run](#the-run)); then the findings as **Broken**,
  **Ugly** and **Fragile**, each with the field, what happens and the sizes, numbered; **What held up**,
  folded (open when nothing broke): a line for each
  field of data with what fits, and one each for the navigation's words and the other labels (`held.ts`);
  **Break again**, beside the count of what broke. While marks are asked for, a line says how many
  of the findings listed for the size or condition on the board are marked: the number of numbers there.
  Under a condition without marks it says how many are listed for it.
- **One finding** (`?break=field~problem`): the value, what happens, where, from what length and the
  longest that fits, the cause, a fix with **Copy**, and **What is this?**. "i of N" and the way back;
  Escape goes back. One still being measured says the value, what happens and where "so far", and
  that its length, cause and fix come next; it has no fix and no answer yet, and turns into the
  ordinary one while open. Opening one shows the state that has the field, the content it breaks with and a
  size or condition it shows at (the current one when it does). At each size a finding lists it draws
  the page seen to show it there, and value, caption, "from" and marks are that page's. A link to a
  finding opens it only in a browser that has the screen's result.
- **Marks** (`marks.ts`, drawn by `BreakMarks.tsx`): while Findings is open, or no panel is, over a
  page that does not run, with **Worst case** or one finding on the board, the renderer draws the same view and
  looks at it (`useBoardLook.ts`). Every finding with one of its `ids` (`lookKey`s) there is marked, and
  no other: its parts outlined in red, amber or grey, and a number, a button that opens it, at the top
  right of the first: outside the text where the page has room, and at the page's edge for a part below
  or beside it. A finding the run does not list for this size is left out, unless it is open. The open one is larger, filled and on top; "no limit" marks
  its field only while it is open. An element with several findings has one mark, the worst, or the open
  one. A finding opened over Worst case stays on Worst case when it shows there. Comment pins and
  unchosen check outlines are not drawn then.
- **Checks**: at the top of [the list](#the-checks-list), **Break all N screens** (**Stop**, then
  **Break again**) with what is being broken and a bar; with a screen chosen, **Break this screen**, and only
  that screen's. While it runs it says the screen at hand, its fields done and the screens done, the
  bar fills by fields, and the list's heading counts the problems "so far". Screens that could not be tried are one folded line for each reason. What breaks is listed with the other
  problems, one for each finding. A screen that could not be tried is named. One screen is broken
  from Review's Findings.
- A result is of one text size: at another of the project's sizes the screen is not tried yet. A result at
  200 % is named as before the setting.
- Results are [kept](#kept-results); what a person says of a break is stored
  person answers.

**Screens kept as folders** (`breaking/folder.ts`, `shape.ts`) are tried on every key they bind,
described or not. Where the schema says nothing of a key, or what it says is of another shape than the
content has there, the field is a text, number, switch or list of rows by what the content of all the
screen's states holds; what the schema does say wins. A text that is only `true` or `false` is a
switch. What only `locales/` holds is the interface's own words. A field is tried in a state that
draws it and, when one does, has it in its content. The value is put over that state's content and
drawn as it is, in a run, in a finding's pages and in the four sets; a set leaves out what another
state alone has, and a list the state leaves without rows stays so.

Review works out the content of the screen it shows only; Checks, which says how many screens have
content to try, that of them all. The fields of a schema and a fixture are worked out once
(`features/design/fields.ts`).

#### The run

The renderer runs one requested screen in the first theme. It releases the frame between
fixtures. The viewer reads progress as newline-delimited JSON. Stop cancels the request
and retains the last progress locally. Only a completed screen is saved.

A new problem is told as soon as one field is blamed for it (step 4), in progress with `measuring`
(`progress.ts`), seen at that one place. The mark ends when its round has its length, places, cause
and fix (steps 4 to 6 of all the round's problems); later rounds may add places. Breaks that join a
finding already told as settled wait for that. A marked finding can join another, or turn out to be
told by another of its breaks, before it settles. A stopped or failed run drops the marked ones. A
completed result has no mark.

1. **Places** (`places.ts`): every viewport of the design and 320 px, then every viewport again with
   text at the project's largest (200 % unless set otherwise, none at 100 %) and, for an `rtl` design, right to left (`text200@phone`). The page as designed at a
   viewport is drawn once and is what both conditions there are compared with. A finding says the
   sizes of a condition when it does not show at all of them: "text at 200 % (phone)". With two
   viewports, the narrower wider than 320 px, there are 5 places (7 with `rtl`); with three, 7 (10).
   Each place costs a look for every state, for every state and set, and again for Worst case, so
   these are 5/4 (7/5) and 7/5 (10/6) of the looks with conditions at the widest viewport only,
   before those that trace a break: on the sample design cut to two viewports, 188 rather than 151
   (262 rather than 188 with `rtl`).
2. **Baseline**: the page as designed in each state at each place. Each place visits up to 16 states
   before the next resize. Plain measurements precede simulated conditions at the same size.
   Findings are recorded in the original state order. Only what the baseline does not have is
   news (`lookKey`). A field counts as shown when its element is on this page or on a set's page that
   fills it; only fields never shown, with no finding, are said to be not tried. What a condition alone breaks is a finding of the design's own content.
3. **Sets**: whole fixtures (`rounds.ts`), every field at once. The conditions take sets without the
   interface's own words, so a translation and a condition are not mixed.
4. **Field** (`attribute.ts`): each new problem is tried with one value alone, the nearest fields
   first. If none does it, the finding says it needs other long content (`together`). A text or list
   is halved to the longest that fits.
5. **Cause and fix**: `explain`, once for each finding's problem.
6. **A page for each size** (`settle.ts`): for every size a finding lists, a page is drawn there and
   seen to have it: the value of its page elsewhere if that does it here too, else what the set of
   this size had, narrowed again, and halved to the size it breaks from here. A size with no such page
   is not listed. A result keeps only the values put in (`Use`s), not the content. "From" in a list and
   the suggested schema limit are the smallest of any size.
7. **Findings** (`group.ts`): what one field's one fault does (the page scrolls, text spills, a
   control is out of reach) is one finding at its worst level, and so are fields that break parts
   alike in the same way, or cut one word in the same place. What only a translation breaks is Fragile. A text or list the schema describes without a limit, with
   nothing else wrong is a finding of its own (`limits.ts`).
8. **Worst case after the run** (`worst.ts`): for each size, the values of the findings listed there
   are put into the Worst case set, worst first: values for one field go into different rows of its
   list, a row that gets them being the Demo row again. A translation, and a second value for a field
   there is one of, stay off. The page is looked at once, and the board draws it after a run; before
   and during one it draws the set.

#### Kept results

Break UI keeps each screen's result and Checks each combination's, and whether it loads
(`c|stamp|state|load`, a check's result with no findings), and Styles in use each reading (`u|`), on the installation
(`results.ts`; [designs](designs.md#kept-results)), so a version is checked once for everybody who
sees the project. The name is a stamp (`stamp.ts`). A check, a load and a reading have the stamp of one state: what its
drawing can read of the version (`drawnFrom.ts`), all the tokens, viewports, skins and `RUN`. A save leaves the
results of every state it cannot have changed, also on a screen where another state did. It is worked out from the files alone, in about half a
millisecond a state, so nothing of it is stored. Break UI tries a whole screen, so its stamp is the screen's: the page
and components, all states, the fixture values it binds and their schema, the tokens and the CSS rules that can apply
(`styles.ts`: a rule that names a class or id its markup lacks cannot). Raise `RUN` in `frames.ts` when the worker
or its checks change what a drawing would report. Both the viewer and renderer use it.
Both sides use the selected CSS source text for stamps. Browser-specific serialization
of parsed rules can otherwise create different names for the same screen. Stored
results with different names are recomputed on demand.

After the first paint, a version asks once for every name of its checks and Break UI runs; Checks asks for readings. Coverage requests each missing screen and profile once per pass and
validates all its state names before publishing. A missing answer leaves the
group pending while others proceed. Checks reports the state count and offers
a manual retry. The two automatic retries wait two and four seconds.
Each snapshot reads only entries appended before publication without copying all answers.
Stored reads notify subscribers by project and kind (load, check, comparison, Break UI or reading).
Coverage publishes through a stable source. Checks reads progress,
the Matrix and screen tree watch failures, and approval watches the selected state's load result.
Review reads findings for its current job. Component and stylesheet panels subscribe to the named
version's component changes separately from state comparisons. Only missing results need checks.
The backend saves results received directly from the worker. The viewer cannot upload results.

`GET …/versions/{v}/checks` ([API](api.md)) answers with a design's list of problems for a program. The
worker puts it together in its own browser with the page's modules (`listing.ts`), from the version's
files, the project's largest text, the kept results, what cannot be walked and what was sorted in the
design review. It asks for no drawing. A state with no kept load, check or, where one is read, style
result is counted in `unchecked`; a screen Break UI could try and has not is named in `untried`. Styles
in use is read as in the light theme. Requests alike in project, direction and version share an answer,
and count against the same limit as analysis. An already cancelled request cannot join a shared
job. The list includes the worst 5,000 problems. When truncated, its summary includes severity
counts over the full list. Findings omitted by individual drawings before grouping are reported
separately from the number of grouped problems beyond the limit.

#### Changed since the version before

Alongside the preceding named version, the browser considers one older approval version at a
time, prioritising the screen in view. For those older approvals it reads difference metadata
first and skips the files if no relevant screen differs. It retains verdicts by state and approval
version, so approving one state leaves the rest in place. A failed read stays pending while
other versions proceed. The browser retries failed reads after 30 seconds. A state that could
not be drawn does not inherit a change from its neighbours. The previous named version also
supplies component changes.

#### Approvals and what can be seen

**Changed** lists what looks different from the newest named version before the one shown, which its
hover label names; the filter has no such choice where there is none. The installation says which screens are
made of something else (`GET /design/versions/{version}/differs`). For states on those
screens the [worker](services.md#comparison-worker) draws missing sides
in each profile, theme and size and compares what can be seen of each (`web/frame/seen.ts`): only
what a person could see counts, in the picture or in the words shown. Each side gives two
fingerprints:

| Part | Holds |
| --- | --- |
| `visible` | All that draws: what paints and where, each word and how it is set, pictures and controls with their values |
| `guard` (`seen-guard.ts`) | What a screenshot cannot settle, sorted so that the order of the markup does not count: every word shown with its box and cut, and each drawn line the picture does not wholly show |

Equal `visible` parts are the same, without pixels. Otherwise an unequal `guard` is different, and an
equal one is settled by comparing screenshots ([worker](services.md#comparison-worker)). A line is in
the guard when its box is not wholly inside the screen and inside every box around it that cuts or
scrolls, when something placed over scrolling content lies on it, and when it is a generated box or
marker that can stand away from its element. In doubt a line goes in.

Roles, labels and other accessible names, text for a screen reader alone, rules for hover, focus and
press, the pointer, wrapper order and markup that draws nothing do not count, so none of them ends an
approval. Compare's **Changes** still lists such a change under the files, though not under **Looks
different**. What scrolling brings into a box counts, also where a box around the scrolling one hides
overflow. What is hidden with nothing to scroll it into view does not, and neither does what lies
before the start of a box that scrolls. In a drawing, a `<g>` that does nothing of its own (no
transform, opacity, filter, clip, mask or blend, not hidden) is not counted, its shapes standing in
its place, and the drawing's own size is the one it is shown at, not the `width` and `height` its markup
names. The words are those of the page's text: the same glyph moved into CSS `content`, or text
lying wholly under something that covers it, can still count as a difference. A new screen or state is changed without drawing;
so is every state where themes, sizes or direction changed. One difference settles a state.

The fingerprint walk shares each box's geometry, visibility and overflow readings across
clipping and scroll checks. SVG groups pass their computed style to the shape reader.
Measurements are not reused across drawings.

In one stylesheet pass before the walk the worker collects selectors that can generate
button `::before` or `::after` content. It queries their owners together and reads
the computed pseudo-element styles on candidate buttons. Imported, scoped, nested,
ambiguous or oversized selector sets fall back to direct reads. List markers are
checked independently. For elements without boxes, the visibility check can follow
ordinary `display: contents` wrappers to a visible layout parent. When an element
might itself use `display: contents`, the worker still reads its style and children.

The viewer reads unresolved names through `results/find` every three seconds while the project
has comparison work. A difference settles that candidate immediately. A missing final answer
or three failed reads leaves the state unconfirmed. Changing the view releases the subscription.
No comparison frames run in the viewer. The dependency index (`page.ts`) has an estimated
512 KiB budget and keeps names and placements for individual files.

A failed drawing cannot carry an approval. A later request for the version pair schedules
missing work again. Raise `COMPARE_RUN` when a change in the runtime, fingerprint or pixel
rule could change a verdict.

### Break UI in the check page

Three things the Break UI run and the live screens ask of the frame.

**Conditions.** A load may name `conditions`: `text130`, `text150` or `text200` (every element's computed font size
multiplied,
and a line height given in `px` or `rem`; boxes stay, as with a browser's text-only zoom; `conditions.ts`)
and `rtl` (`dir="rtl"` on the document). Both pages apply them, so a live screen can be looked at in
them. They are undone exactly before the next drawing, and a load with other conditions draws again.
`rtl` turns the direction only; a design that places things with `left` and `right` shows that.

**`look`** answers `looked`: every finding on the page (`checks/look.ts`), with rule, level, message,
what happens, anchors, the list row, which copy of the anchor it is and what a reader sees of it
(`part`: the text, whether a round badge, badge or button holds it, its lines and a split word's
pieces; `say.ts` words a finding with these). It is not compared with anything in the frame: most designs
have cut text, touching parts or wrapped buttons on purpose, so the caller leaves out what the page
with its own content has too (`lookKey`).

| Rule | Level | Finds |
| --- | --- | --- |
| `page-scrolls-sideways`, `scrolls-both-ways`, `text-spills-out`, `lies-over-another`, `unformatted-value` | broken (`scrolls-both-ways` ugly) | As Checks do; right to left is measured from the right |
| `text-cut-off` | broken | As Checks do, and lines hidden whole below a box's fixed height |
| `out-of-reach` | broken | A button, link or field cut away by what is around it, outside a page that does not scroll there, or squeezed to nothing |
| `squashed` | ugly | A picture, icon or round avatar narrower than its shape (not a chip as wide as its text) |
| `badge-wraps` | ugly | A painted or bordered button, or a small painted box with one piece of text, on more than one line |
| `word-broken` | ugly; broken for a label of up to 12 characters left with one letter on a line | A run of 2 to 20 letters or figures on more than one line. Not with `hyphens: auto`, in an address, link or file name, or in Chinese, Japanese, Korean, Thai, Lao, Khmer or Burmese |
| `touches-neighbour` | ugly | Two elements with ids side by side with less than 1 px between them |
| `letters-cut` | ugly | As Checks do |
| `cut-no-way-to-read` | fragile | Cut with an ellipsis or a line limit, with no `title`, link or `data-press` around it |

"No limit in the schema" is of the content, not the page: `breaking/limits.ts`.

**`explain`** takes findings (rule and anchors, up to 50) and answers each with a cause and a fix
(`frame/fix/`). The usual reasons are read from the computed and written styles (a minimum width of
`auto`, a fixed width or height, `nowrap`, a `1fr` grid column, shrinking, a tight line height). Their
CSS is added to the page one candidate at a time, the fewest declarations first, at most 60 for a
finding. One is offered only when the finding is gone, nothing new is found and no text is left in a
column a few letters wide; then it is taken out and scroll positions are put back. The selector is the
design's rule that sets the property when it names only that part, else the design's classes that pick
it out (its own, or a holder's before them), else its `data-id` (`selector.ts`). With no CSS that works, `fix` is null, and `cause` is said only where the style itself shows
it. After 10 s the tries stop and the rest are left out, to be asked again; a finding that takes all
of that by itself is told without a fix.

### Sorting what breaks

Under an open finding, **What is this?** takes one of three answers (`SortChoice.tsx`), stored by the
installation ([designs](designs.md#sorted-breaks)); then the next finding opens. Each says what it
does before it is given. **Bug** adds a comment pinned to the finding's element with the value, what
happens, where, from what size, the cause and the fix, cut to a comment's 4,000 characters; if only
the second write fails, trying again adds no second comment. The answer is announced. Viewers see no
question and no Undo.

A sorted finding is left out of the counts, lists and marks (`sorting.ts`) while it holds: the same
rule at the same or a larger size; for **Can't happen**, any rule at that size or larger. An answer
kept before the run had these rules holds for those that mean the same (`sideways-scroll`,
`off-screen`, `clipped-text`, `spilled-text`, `overlap`). It is listed
again when a smaller size breaks, when the field's schema differs (`fingerprint`, without titles,
descriptions, examples and defaults), or when a bug's comment is resolved. A finding without a size
is sorted alone. Checks' **Sorted** (`?sorted=1`) lists every answer, says which no longer hold,
links a bug's comment, and has **Undo**. A link to a sorted finding says how it was sorted.

A finding that stands for several fields (those that break alike) says which its answer covers, and
is left out only while every one is answered for, each at its own schema. When another field joins,
it is listed again and says which are answered for and which are not; answering it covers them all.
An answer from before `also` was kept holds for the whole finding of the field it names.

### Components in Review

A design with components has two [folding sections](#folding-sections) in its Review's side panel,
**Screens** and **Components**, and a third, [Stylesheet](#stylesheet). Icons, the logo and artwork are not
among them ([designs](designs.md#icons-and-artwork)). The Components list (`features/design/componentSection.tsx`) has
a row for each component, the same row as a state's (`componentRows.ts`): a mark, red for an open
comment, amber for a fix to check, blue for changed, the approved mark once approved, else hollow; at the end the word
("fixed", "changed", "approve again") or the number of open comments, and only where there is neither the screens that
use it ("3 screens" or "unused"), which are else in the row's hover label. **Changed** is a component
whose own file, or the file of one it places, differs from the last named version's, the version the
screens are held against (`changed/components.ts`); styles and tokens do not mark it, nor
[where a press leads](designs.md#where-a-press-leads). **Approve
again** and **Not decided** are as for states. The panel's
[one search and filter](#the-screens-line) leave what is listed. The rows are by name. Previous, next, `j`
and `k` go through what the filter and the search list: from a component not listed they go to the
nearest, and only how many are listed is said. Opening the section changes nothing on the stage.

Without screens the Screens section says 0 and "No screens yet", there is no Flows section, rows say nothing of use
and a component has no Uses tab. `/design/screens`, with no screen id, is Review's address then; the component or
Stylesheet page shown is in the query as ever, so reload, back, copied links and the version menu work, and either kind
of version can be switched to from the other.

A component with a [sample](designs.md#samples) is drawn from it, on its own page and on a sheet: the plain use, then
each option once, its name under it (`componentSample.ts`). One without is drawn from its uses on the screens, else
bare. Its uses on screens stay listed in Uses. The page is live: hover, focus and press show as the browser gives them;
in Comment a click also starts a comment there.

A component marked [`data-piece`](designs.md#components) has no row, no place in the top bar's menu
and no Checks warning (`listedComponents`), and Inspect passes it over for the component around it.
A link to a comment on one still puts it on the stage.

#### Component sheets

Components with the same [`data-sheet`](designs.md#components) label are one page
(`componentSheets.ts`); one without it has its own, as above.

- **List and menu**: one row and one entry, under the label. The row says how many components are on
  it, its mark, filter and open count are theirs together. The
  search also finds it by a component's name, and the row then goes to that component. Previous and
  next step over a sheet as one.
- **Stage**: each component's name over a thin rule, its kinds beside each other under it, each
  kind's name under its drawing (`boardOf`), at most 200 kinds of each. The components stand side by
  side from the top left and wrap to rows. The names are part of the drawn page, in its own ink and
  sized against Fit's scale, so they take their room and read at their own size when Fit draws the
  sheet below 1:1; a component alone names its kinds the same way. A zoom scales the page as it
  is: the names are not sized anew for it, so the drawings keep their rows and places at every
  zoom, and zoomed far out the names are small. A heading is never wider than the width the page
  wraps at. Names sized from the drawing change the drawing, so for one component, look and room
  they go back only a few times and then only grow, as the width the kinds wrap at does
  (`useBoardSteps.ts`). Fit fits the width only, never above 1:1, and
  the stage scrolls, also while two versions are compared, which is side by side only; `?component=<name>` brings that component's heading into view
  (`SheetHeads.tsx`). One frame draws the whole sheet, not only what is near the view; to keep it
  light it is asked for at most about 1000 elements' places.
- **Hidden and floating components**: a sheet has no screen to open anything, so the frame shows
  each kind in its own cell (`web/frame/shown.ts`): its outermost element is shown where the design
  hides it until a state opens it, and on down while it still draws nothing; what is `position:
  fixed`, and an absolute outermost element, is set into the cell, so that the cell takes its
  height. What a `hidden` attribute hides stays hidden. A kind that still takes no room is said
  under the component's heading ("draws nothing").
- **A kind made for another ground**, such as white text for a dark stage, would be all but unseen on
  the page's: where its text is that close to the page's colour and it has no ground of its own, the
  page's ink stands behind the drawing, on a sheet and on a component's own page.
- One frame draws the whole sheet, not only what is near the
  view; to keep it light it is asked for at most about 1000 elements' places.
- **Uses** lists the sheet's components, the named one open, each folding to its kinds and screens;
  what is open is strong.
- **Comments** are those of every component on the sheet, pinned where each is drawn. Each stays on
  its own component: choosing one, or following its link, goes to `?component=<its component>`.
- **Approve** covers every component of the sheet (`ComponentPage.names`). Its row is approved only
  when all are, and is listed under the filter's choices by any of them.

A component picked (`?component=<name>`; a state picked takes the stage back) stands alone on the
stage (`ComponentReview.tsx`, `componentBoard.ts`), live, in the theme, size and content chosen:
each kind of its sample, else each the design's screens use, at most 200, and how many more; where there is more than one,
each with its name under it. A kind is what a use's properties change of the look: those that the shared styles or
the component's own select on
(`[data-prop-…]`, by the values it names), and those the template writes into a state attribute
such as `disabled` (an `aria-` one only where a style selects on it; `false` is the plain one); `hidden` only hides, so it is no kind and a kind is drawn without it. A use's
`data-` attributes (all but `data-id`) reach the drawn component as a screen's do. They tell kinds
apart only as a state the component's template writes (`data-attr-aria-pressed="prop:data-x"`: a
`pressed` kind, and `false` is the plain one) or as a value its own `<style>` selects; a selector of
their presence mostly says where a use is placed. Of one kind's uses, those with the fewest `data-`
attributes are drawn first. A label is in words where the property and value read as words, else as
written (`v5=13`). Other properties are content. A kind is drawn from one of its uses, resolved where it stands (`componentResolve.ts`):
its `data`, its list row, what the component around it says and what its slots are given. A use that
does not draw by itself gives way to the next; a kind none of whose uses draws is left out and
counted in the caption. A state that opens it opens it. Comments are the
component's ([designs](designs.md#comments-on-a-component)). **Approve** and Undo stand at the
foot of the right panel, under both tabs (`partApproval.tsx`; [designs](designs.md#approving-components-and-pages)),
also with `a`: after a change it says who approved before and which files differ, and where approving
would settle states it [asks what to approve](#changed-by-parts-only). On a component with a `data-sheet` it covers the whole sheet and says so
("Approve Controls · 4"). It has no findings or Play; for Compare see
[changed by parts only](#changed-by-parts-only).

[Inspect](#comment-inspect-and-play) works as on a screen (`componentInspect.tsx`), on the elements
the components draw, not on the cells and headings the page holds them in. The crumbs start with the
component's or sheet's title, the **Part** list says each element's kind, and a component on the
stage is named with its **Used on N screens** and nothing to open. **Comment on this** pins the
comment to the element in the component's file, on the kind it was chosen in, as a press does. Its
other uses are not outlined.

Its right panel has two tabs (`ComponentPanel.tsx`): **Uses** and **Comments**. Uses is open when a
component is opened, unless the link names a comment or another panel; a closed panel stays closed
from one component to the next, and the top bar's comments button and `t` go to Comments. A comment
can be started from either. Uses lists every kind, those not drawn too, as a row with its number of
uses that folds open to the screens that use it, each with how often, a press opening it in Inspect.
A component of one kind lists its screens directly; an unused one says "No screen uses it." While
comparing, a component's screens are listed directly whatever its kinds.

A named kind's cell is at least as wide as its label, and cells wrap to rows. The frame keeps the chosen
size's width, so the design is the one of that size; **Fit** scales to what is drawn, not to the page
(`useDrawingSize.ts`): 1:1 or more unless it does not fit, up to 2x. Width, 1:1 and zoom keep their
meaning.

The uses are read from the screens' markup as the frame expands it (`componentUses.ts`), a list's
rows counted from the profile's fixture, once for a version and profile, after the page has drawn.

In Inspect a part a component draws names the component (press it to open it) and **Used on N
screens**, which folds open to each screen with how often, a press opening it. The other uses on the
page are outlined with a dashed line, and the chosen part is named "Button · used on 3 screens".

### Messages on the stage

What stands in the page's place keeps the stage's surround, with the drawn picture and no box of its
own (`components/Message.tsx`): a design being opened, not there or not to be shown, a screen the
version lacks, a state that does not load, a case one side lacks, and Matrix with no state left by
its filters. Compare on variants with nothing to draw keeps the screens' panel and Compare's bar,
its page modes off. A case the design lacks keeps the comments of the design's screen beside it.

### Folding sections

`components/RailSections.tsx`: any number of sections in a fixed order, one open. Those after it
stand at the bottom of the panel above previous and next, those before it at the top, and only the
open one's list scrolls. A heading has a chevron, the name and how many rows it lists, and 8 px
stand under each one above the open section. The open one
is in the link (`?list=`). A design
with no flows, components or Stylesheet page and screenshot Review have no sections; Compare on
variants has them only while it plays, for the flows.

In a design's Review the sections are Screens, Flows, Components and Stylesheet. **Flows**
(`features/design/flowSection.tsx`) lists the design's flows by name; choosing one starts
[Play](#comment-inspect-and-play) on it, from whatever is on the stage. Under the running one are
its steps, named by their places, done or now; its row says how far it has come ("2 of 3") or
"done", and a press folds the steps. A step is only said, not pressed. A step's mark is its state's,
as under Screens (walked is said in words only), and every flow's row has the mark of the states it
goes through and the interactions its steps make (`flowStanding.ts`), by a screen's rule: approved only when every
one is, else changes, then fixed, else not decided. A flow that cannot be walked is never marked approved. A flow
has no approval of its own.
Previous and next, and `j`/`k`, go from flow to flow. The search finds a flow by name; the filter
leaves the flows that start at or go through a state it lists, and previous and next go through
those; a step it lists carries its state's word for why (such as **changed**), and the other steps
stay.
A flow that cannot be walked to its end says **no way there** on its row ([ways](designs.md#ways)). Checks lists them as warnings under
**Flows** and **Interactions**, each with its file and line; what is written for the whole design
stands in a row of its own, **Interactions**.

### Stylesheet

The third section of a design's Review panel (`features/design/stylesheet/`), with the pages that
hold something, in this order: [**Brand**](#brand-page) (the logo), **Colours**, **Type**, **Spacing**, **Radius**, **Shadow** (the tokens
of `tokens.json` whose names start `color.`, `font.`/`text.`/`type.`, `space.`/`spacing.`, `radius.`
and `shadow.`), **Motion** (the `motion.` tokens and the `@keyframes` of `styles/motion.css`),
**Icons** and **Artwork** ([designs](designs.md#icons-and-artwork)). The heading counts the pages
listed. A row is as a component's: the approved mark once approved, else an open comment,
a fix to check, "changed" where the page differs from the last named version's, "approve again", else
hollow; at the end that word or the number of open comments, else the number it holds. The panel's
[one search and filter](#the-screens-line) leave what is listed. Previous, next, `j` and `k` go through the pages listed. The page is in the link
(`?style=colours`).

A page is drawn live on the stage by the frame, in the theme chosen and laid out as wide as the
stage (or the size chosen where that is narrower) at 100 %, so its values, styles,
icons and motions are the design's own; a long page scrolls inside. Each token says its value in that
theme and how often the design reads it with `var()`; a dot marks what changed. Spacing and Radius
run from small to large, the rest as the file has them. Brand is [a composed page](#brand-page). **Play** runs a motion on a sample: keyframes
with the `animation` value a rule of the design uses them by (else 600 ms), a duration or easing token
on a moving dot; with reduced motion nothing moves. Icons is a grid of every kind. Artwork is a grid
of every drawing, one for each kind of a file that has kinds, under the file's and the kind's name,
and the page counts drawings. One larger than its cell is scaled down, what the design's styles hide
outside its place revealed as on a [component sheet](#components-in-review) (`web/frame/shown.ts`), a
drawing with a `viewBox` and no width taken from that. One that takes its size from its place (no
width of its own, or a picture with none written) gets the cell's. A kind that says words or takes an
attribute from content reads what its first use reads (`artContent.ts`). Pictures are fetched even
when written `loading="lazy"`, and the drawing is measured again once they are read. One that takes no
room, or is an `svg` with nothing shown in it, is said to draw nothing; each is laid out and painted
only when near the view (`content-visibility`). Changed marks a drawing whose file, without the
elements of its other kinds, differs. There is nothing to edit
on these pages, and no Play. A link to an icon's, the logo's or an artwork's component, or to a comment on one,
opens its page. The page's **Approve** stands at the foot of the comments panel (`partApproval.tsx`,
also `a`; [designs](designs.md#approving-components-and-pages)).

A page's comments ([designs](designs.md#comments-on-the-stylesheet)) work as a component's: the right
panel, pins, the comment box, history, reply, fixed and reopen (`stylesheet/comments.ts`). Until the page
is approved, a line over its comments says where it stands. A press on
an item comments on it, a press beside them on the page; on Icons, Brand and Artwork only drawings take
comments. A motion's **Play** starts no comment. A comment whose token or motion is gone is with the
gone comments.

[Inspect](#comment-inspect-and-play) works here too (`stylesheet/pageInspect.tsx`), on the items
and, on Icons, Brand and Artwork, on the elements of their drawings. A token says its name, value and how
often it is used, and a motion its name and `animation` value, from the design's files: the cards
drawn around them are the viewer's own and are not measured, but for the size shown. An element of a
drawing says what a screen's part does. An icon says the screens that use that kind, an artwork
those that use it, or that kind of it. A motion does not play while inspecting. **Comment on this** comments as a press
on that place does.

<a id="brand-page"></a>**Brand** ([designs](designs.md#brand); `stylesheet/brand.ts` places, `board.ts` draws) reads as the
logo pages of a brand guide. A section is there only when the design has what it needs:

1. **Logo**: the `horizontal` drawing, else `symbol`, else the first, large and alone.
2. **Versions**: each other kind by its plain name, any other by its own.
3. **On backgrounds**: on light, on dark (a `dark` theme), on the brand colour (`color.brand-primary`, else the
   first `color.brand-*`; the main drawing's one-colour version where there is one, its ink `color.on-brand`, else
   `color.bg`) and each one-colour version. A ground takes the design's theme and says `data-ground`.
4. **Clear space and smallest size**: the margin drawn dashed with its measure, and the drawing at the smallest
   height, both as the design's template says them, else left out.
5. **Small sizes**: the `symbol` at 16, 24, 32 and 48 px.
6. **App icon**: the `app-icon` drawing large, and at 32 px in a browser tab with the project's name.
7. **Brand colours**: the `color.brand-*` tokens with their values. They are commented on on Colours.

A drawing is commented on, inspected, marked changed and compared once, where it first stands; a press on it
elsewhere on the page is on the same one. The page is approved whole.

The screens list may have named groups ([designs](designs.md#groups-of-screens),
`components/ScreenGroups.tsx`): a heading that folds, with a rule around it, saying while folded the
open comments and the mark inside. Folds are kept while the panel is made anew; going to a screen
opens its group, and another filter or search opens all. Filter, search, counts and previous and next
work through the groups.

### Changed by parts only

A state whose approval does not carry and that only components and Stylesheet pages changed, however
many ([designs](designs.md#approving-components-and-pages)), is looked at on those parts, not on its
screen. Under **Changed**, Screens does not list it. One link at the end of the list stands for all of
them: "5 more changed only by Button", or, with several parts, "114 more changed only by 3
components" ("pages", "components and pages"). It opens the first part not yet approved, a component
before a page (`partStands.ts`). Each such part's row says how many states wait on it ("5 states"),
a state that needs two parts counting on both, and "approved" once it is. A state its screen's
markup, its own states.json entry or its own content changed stays listed. So does one never
approved, and each state that a part approved alone changed ("changed by Button"). The counts and the
link leave out states whose approval stands again; those states stay off Screens.

On a component or Stylesheet page the dock's Compare (`ComparePart`) has the named version before, and a
press compares with it; the path then changes which. Once the design has had a variant it is a menu, as on
a screen: **An earlier version** and [**Variants**](#variants-of-a-part), which says "2 for this page" (or
component), "none change this page", "N closed", or "N open" while the variants are being read, which is
when the menu is asked for. The picker's Compare keeps the
part on view too. While comparing, a component or Stylesheet page is drawn as both versions have it
(`PartCompare.tsx`): the component or its sheet at one scale, side by side, alone, swipe or
difference; a page side by side or alone. Its panel is the part's own, with **Uses** (components),
**Comments** and **Approve**. Previous, next, `j` and `k` go through the open section. **Approve** on
a part that would settle states asks first: **Only Button** approves it alone, **Button and 5
states** settles them too. Where states it changed wait on other parts, the question says so ("74 more
also need Tag"), and so does the foot of the approved part ("74 states also need Tag"). A part that
has no state to take along is approved at once. **Undo** takes back either. States that wait on screens that use
the part, where something else changed too, are offered with it (`partStates.ts`): the question counts them and says
what else changed ("shared styles and 2 components"), and each gets an approval of its own. One with a
comment not yet fixed is left to its screen. Once the part is approved, a line at the foot, "180 states using
it wait", asks about them again.

### The Screens line

A design's Review has one search field under **Theme** and **Content**, over every section, with the
filter icon inside it at its right end (`features/design/useRail.ts`). What is typed and chosen
applies to Screens, Components and Stylesheet together, is kept from page to page and is not in the
link. Its menu counts the rows of all three; filtered, the icon looks pressed
and the field says "Search in Changed". A section without a match shows 0 and, open, says so.
Each heading's number is of the rows it lists, a screen's states each counted.
The count at the panel's foot goes through the rows listed in the open section: `0`, with both
arrows off, when there is none. A screen's compare view has this foot too; `j` and `k` walk the
changes there, so its labels do not name them.

A screenshot Review and Compare on variants have the same field over their one list, held by the panel
(`components/ScreenTree.tsx`). The filter's menu (`components/ScreensLine.tsx`), **Show**, opens beside the
panel as Theme's does, by resting on the icon too: **All**, then **Open comments**, **Fixed, check it**,
**Changed**, **Hidden changes**, **Approve again** and **Not decided**, each with its number of states. A choice with none is left
out unless it is chosen. The choice is not in the link.

A search leaves the screens and states whose names hold every word typed, within the choice: a screen's name
brings all its states, and "home add" its state. Enter goes to the first and Escape clears. Previous and next go
through the choice, not the search, and the search is not kept.
Pointing at the place between previous and next says what it counts: "over every screen", or "in this
list" where the filter is on.

A press on a screen whose states show folds them, and its row then stands for the state on view;
another press, going to another state or choosing another filter or search opens them again.

A state is listed under every choice that holds of it (`components/screenRows.ts`), so the numbers
may add up to more than All: **Open comments** and **Fixed, check it** by its comments, approved or
not; **Changed** where it changed, from the named version before, or for a state whose approval did
not carry, from the version approved; **Approve again** for such a state that did not
change; **Not decided** where there is no decision. A state that may have changed, by what its
drawings read, is listed at once as "may have changed", and under the list stands "Checking 12 states that may
have changed". Drawing it settles it: it then says "changed", or it leaves the list. One that looks the same
because what changed is out of view goes to **Hidden changes** and says "changed, hidden" wherever it is listed;
Changed does not count it, and with nothing else to list says "No visible changes." "Still comparing 12 states" is said only until
their screens are sorted ([how](designs.md#which-screens-differ)). A hidden change keeps the state's approval,
and the panel then says "Approved. Something in it changed, but it is hidden in this state." A screenshot Review has no "approve again". A screen with a comment or a change that none of its states
holds is listed as one row.

A row says one of these whatever the filter, the first that holds: an open comment (red, with the
count), a fix to check ("fixed"), a change ("changed"), "approve again", a hidden change ("changed, hidden"), else not decided. An
approved state's row says it is approved.

Choosing opens the first match when what is on view is not one. Previous, next, `j` and `k` go
through the matches; from a state that is not one the foot reads "2 states" and they go to the
nearest.

## Live updates

`features/live`. While a design's screen is up, the tab listens on
`GET /api/v1/projects/{p}/events` ([services](services.md#live-updates)), and what a word names is
read again by the queries that already read it: `design` the head, review and directions; `review`
and `comparisons` the review; `directions` the list. Their timers (2 s, 5 s, 2 s or 10 s) rest
while the stream is up. A design that is not found (404) is said once: it is not asked for again, by
retry, timer, focus or stream, until the page is loaded again. No other read is retried on a 404
either; a failed connection and a server error still are.

- One tab of a browser holds a project's stream (a Web Lock) and passes each word to the others
  (`BroadcastChannel`); when it closes or hides, another takes the lock. Over plain HTTP on
  another name than this machine's there are no locks and every tab holds its own.
- If a Web Lock request fails, the tab opens its own stream. A disconnected holder reconnects
  on the browser's online event. Closed sources and unknown messages cannot restore live status.
- When a stream comes up, at first or after a gap, everything it covers is read once, with the
  `ETag` where there is one, so nothing said in between is missed.
- The stream is down when it errors, or says nothing for 60 s (a proxy that holds or cuts it):
  the timers come back. A refused connection (429, 401, a restarting server's 502) is tried again
  after 10 s.
- A tab hidden for 30 s lets its stream go, and joins and reads once when it is seen again.

## Nginx

Strict CSP (`default-src 'self'`, no inline script, no eval), `nosniff`,
`frame-ancestors 'none'`; hashed assets immutable, `index.html` `no-cache`. The two frame pages
(`~ "^/frame/(index|check)\.[0-9a-f]{12}\.html$"`) are `private, immutable`; any other `/frame/`
name is a 404 marked `no-store`, and a 404 for a frame name carries no `Cache-Control`. They have
their own policy, written by the build to `dist/frame-headers.conf` (the image's
`/etc/nginx/snippets/frame-headers.conf`): `default-src 'none'; script-src 'sha256-…'` (both inline
scripts' hashes) `; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none';
form-action 'none'; frame-ancestors 'self'`. A deployment with its own Nginx config includes that
snippet in a location with that expression (quoted, for its braces). Schema checks are
precompiled Ajv code. Gzip for HTML, CSS and JavaScript (no image), and of the API only for the
comparison index, `…/design`, `…/design/review`, `…/design/versions/{v}/files` and
`…/revisions/{r}`: large answers that hold no session, check or access token, so none is ever in a
compressed body (BREACH). Their `ETag`s turn weak (`W/`), which `If-None-Match` accepts;
`review.json`, written with `If-Match`, stays uncompressed. A deployment with its own Nginx config
copies that location. `/api/v1/imports/` is passed unbuffered (4 GiB, 30 min), and
`/api/v1/projects/{p}/events` unbuffered, uncompressed and left open while it speaks (90 s of
quiet ends it). `/api/`, `/mcp`,
`/oauth/` and `/.well-known/oauth-*` go to the backend (in development, Vite's proxy does the
same); any other path, `/consent` included, is the app's. The access log has each request's path without its
query, and its time: `took` in all, `backend` until the backend had answered, `first` until it began to.

## Docs site

`site/`: Astro Starlight with its own `package.json` and lock (not a workspace). Pages
describe only what is built. The `docs` stage of the `Dockerfile` builds it into the `web`
image at `/docs/`; the public copy uses `DOCS_SITE`, `DOCS_BASE=/design/docs` and an empty
`DOCS_APP_URL`. Its CSP (`site/csp-header.mjs` → `docs-csp.conf`) is the app's plus a SHA-256
per inline script and style Starlight emits, and `'wasm-unsafe-eval'` for Pagefind search. The
build fails on an inline event handler or a broken link.
