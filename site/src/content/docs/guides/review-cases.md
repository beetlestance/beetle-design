---
title: Review and approve
description: Look at each screen and state at full size, comment on it and approve it, on screenshots and live designs.
sidebar:
  order: 1
---

Select a project's card on Home. A project of screenshots opens in **Review**, which shows the
latest revision one case at a time; a live design opens in its Matrix, and choosing a screen
there opens [Review of the design](#review-a-live-design). The rest of this page is about
screenshots unless it says otherwise. The link has the case and shot in it, so a reload or
a pasted link opens the same view.

The first time you open Review in a browser, a five-step guide points out each part:
the path, the screens, the review loop, the screenshot and the dock. It rings the part it
explains and dims nothing. **Next** and **Back** move through it, and **Skip**, `Escape` or **Start
reviewing** close it (on Matrix and Checks, the last button is **Back to**
that screen). Press `?`, or choose **Guide** in the help button's menu (a question mark in a
circle, beside the screens), to see it again. Matrix and Checks have the same button and `?`
key; there the guide starts at the
screens, and steps about parts only Review has say so. The samples on Home, marked **Example**,
are a good place to try it.

## What you see

- **Top left:** the house (all projects, on Home), the project, the version on screen (v1, v2, …; its
  menu lists them all and [compares](/guides/compare-revisions/) them), and the screen on view, which you can change there.
- **Left:** the side panel. **Theme** picks light or dark. Under it every screen with its states:
  the current screen is open, and clicking another opens it. A state's mark is grey while not
  decided, green when approved, red when changes are requested and yellow when a fix waits for
  you, and blue when it changed; a word or the number of open comments says why it waits. The
  filter icon beside **Screens** lists only the open comments, the fixes to check, what changed or
  what is not decided, and its badge counts the comments and fixes to look at. The first button of the dock hides
  and shows the panel.
  In a design with components the panel has two headings, **Screens** and **Components**; one is
  open at a time, and the other stands as one line above or below it. A component picked stands
  alone on the page in each kind the screens use, and takes comments of its own, which no screen's
  status counts. It has no Approve.
- **Top right:** in a project with a design, the Design / Implementation switch; then the screens:
  Review, [Matrix](/guides/matrix/) and [Checks](/guides/coverage-findings/) (`1` to `3`); the
  comments button (with the number still open), the findings button (with the number found), the
  theme of the app and help. What cannot be opened is greyed and says why.
- **Foot of the left panel:** previous, the place ("1 / 5") and next (`k`, `j`).
- **Foot of the right panel:** **Approve** (`a`). It opens the next in the list that still needs an
  approval; `k` goes back to undo one. The keys work with the panels closed too.
- **Right:** the panel with two tabs, **Comments** (`t`) and **Findings** (`h`). × closes it. On a
  design, **Screen** and **State** above them say what the panel is about: the state you look at, or
  every state of its screen. On **Screen**, each comment names its state, and **Approve** approves
  every state that still waits, after asking.
- **Bottom:** the view dock, in the middle of the window: the viewport, the variant if there is one, the size (fit and width
  icons, or 1:1) and the scale in percent, the surround, Focus (`f`), the pin (`p`) and **Compare**,
  which starts comparing with the design where there is one, else with the version before, else
  with the board or the other theme, and opens the ways to do it (swipe and difference need a
  board, or a failed comparison as described below). `b` steps through the board and theme ways.
  The pin unpins it: it then hides, leaving a small handle, and comes back when
  you point at the bottom edge, Tab into it or press a dock key.

Point at any control, or Tab to it, for its name and its keys. **Show labels** in the Help menu
puts a short name under every icon instead.

You need a window at least 768 px wide, such as a tablet or a computer. A smaller one says so and
offers **Copy link**; signing in and approving an app work at any size.

Each image shows its thumbnail until the full image arrives. The path and the dock already
say which case, skin and viewport you are looking at, so a screenshot on its own has no
caption. Beside its board or the other skin, a caption names each panel.

The **Findings** tab gives the case's section, status and note, and every finding on its
screenshots; **Outlined on the screenshot** shows one there. It also says which
screenshots were not scanned: that is not the same as clean. A linked finding is outlined on the screenshot, and a note above it names its rule.
Other findings with a box on the same shot get a fainter outline. Click a box, or Tab to it and press `Enter`, for the finding's details beside it: its impact, rule,
message, the element's selector with **Copy selector**, and its HTML. `Escape` or a click
elsewhere closes them. A finding the scan could not place on the image says **Not measured
on the screenshot** and why.

A shot whose screenshot comparison failed in the run (an imported Playwright run) is the
baseline image; the run's own images come with it. **Beside** shows the baseline next to
**Actual · this run**, **Alone** the Actual with its changed regions outlined, **Swipe**
one against the other and **Difference** the run's diff image. Both skins is off for such a
shot: the run compared one skin only. A case marked `test.fixme` was not captured: the
screen says why and that nothing is expected of it. Beside the other skin, a skin that
lacks the shot shows where it would be, named as missing.

To zoom the screenshot, pinch on a trackpad or scroll with `Ctrl` or `⌘` held over it: only
the screenshot grows, from 10 % to 800 %, around the pointer, and the bars and the dock stay
as they are. Scroll with two fingers to move around. Beside a board, a revision or the other
skin, both panels zoom together. The dock's size group shows the percentage; **Fit**,
**Width** and **1:1** snap back, and the next case opens at your size.

## Comments and approval

Click a point on the screenshot to write a comment pinned there, or press `c` for one
without a pin. To pin it from the keyboard, choose **Place pin** in the comment box and move the
point with the arrow keys ([keyboard guide](/guides/keyboard-accessibility/#place-a-pin-from-the-keyboard)). **Comment** saves it. Press `t` for the case's comments: each shows who wrote it, open, fixed, resolved
or reopened, the revision it was made on ("from v1" for an earlier one) and the agent's note when
fixed. A line says when the screenshot is gone, or a fix did not change it. Fixed comments have **Resolve** and **Reopen**.

A resolved comment leaves the list and its pin leaves the screenshot. It is folded at the end of
the list behind **N resolved**: open it to read them and to see their pins, close it to hide them.
A link to a resolved comment opens it for you. The other comments keep their numbers. Designs and
directions work the same way.

When old screenshots have been [cleared](/guides/installation/#old-screenshots), that version
says so and takes no new comment or approval.

A comment on a screenshot that the revision no longer has is folded at the end of the list, with
a small picture of how it was. A comment on a screen or state that is gone altogether is not lost: a
line at the foot of the side panel opens it with its old name, so you can still resolve or
reopen it.

A case's status follows from what is said:

- **Approved**: you approved it, nobody has commented or reopened a comment since, and its
  screenshots still look as approved.
- **Changes requested**: a person's comment is open or reopened. To ask for changes, comment.
- **Fixed, check it**: the fixes are in; resolve each or reopen it.
- **Not decided**: nothing of these.

A comment an agent writes does not change the status. While your comment is open you can
**Edit** it, **Delete** it or **Resolve** it; an Admin can resolve it too, but nobody else can edit or delete it, and a deletion is
listed in the audit log without the words.

**Approve** (`a`) asks first when the case still has open comments; they stay open. An approval
records the revision and the case's screenshots it was made on. **Undo**, beside the approval at
the foot of the panel, takes it back. Only the newest revision can be approved.

An approval holds in later revisions while the case's screenshots look the same as the ones you
approved. When one looks different, or a screenshot, theme or viewport was added or removed, the
case is no longer approved: above **Approve** it says what **Changed** and **Approved by** you,
**before this change**. Right after an upload it can say **comparing** for a while; the screenshots
are compared one at a time, after the upload. If two cannot be compared it says **Approve again**.
Fixes, resolutions and approvals name who made them
([who did what](/guides/installation/#who-did-what)).

### Share a comment

Each comment in the panel has a link button (**Copy link**) at the end of its first line. It
copies a link to that comment and the status line above the dock says **Link copied.** When the
browser does not allow the clipboard, the link shows there in a field, selected: copy it with
`Ctrl` or `⌘` `C`. Opening the link shows the case and shot with the comments open, that comment
outlined, and its pin pulsing once (not when your system reduces motion). It works for fixed and
resolved comments too, and for Viewers, who see it read only. If the comment was removed, the case
opens as usual and the status line says the comment is not in this review.

Everything is saved in the installation at once, where an agent reads it as
`review.json`. If someone else saved first, your change is applied to their version; if
it no longer fits, or the installation refuses it, a message says why and nothing is
saved.

## Review a live design

In a design, **Review** draws one screen live. The left panel picks the theme, the
[content](/guides/design-checks/#look-at-the-content) and the screen and state; the bar at the
bottom picks the size, and at its end says what a press on the page does: **Comment**, **Inspect** or
**Play**.

- **Comment:** press an element on the page, or press `c`. The box names the element with its
  id; open that field to choose another. The pin
  follows the element through themes and sizes. An agent marks it fixed with a note; you then
  **Resolve** or **Reopen** it. A comment says what it is on in words, such as "On the Mark done
  button"; hover over it for the element's id, and press it to copy the id.
- **Inspect** (`d`): point at a part to see its name and size, and press it to see its text, spacing,
  look, content limits and behaviour in the right panel, named by the design's tokens. A value no
  token gives says so. Press a line to copy it. With one chosen, point at another to see the
  distance between them. `Escape` clears, then goes back to Comment.
- **Play** (`r`): press what opens a menu or dialog and move between states, as in the product.
  Screenshots are pictures, so they can be neither inspected nor played.
- **Approve** (`a`) applies to one screen, on a named version. A draft, an older version and a
  state that does not load cannot be approved. When a
  screen changed after you approved it, the panel names the files.
- **Versions:** a design opens at its newest named version, or at the draft while none is named. The
  version in the path lists the named ones and the latest draft; choose the draft to watch it as it
  is saved. Older versions are read only. From a named version you can
  [compare](/guides/design-checks/#what-changed-between-two-versions) it or
  [hand it off](/guides/design-implementation/#hand-a-version-to-whoever-builds-it).
- **Findings** (`h`) lists what [the checks](/guides/design-checks/) found on the page.

People do not edit a design in the browser; [agents](/guides/connect-agent/) or the
[command line](/guides/command-line/) do. The design's tabs are Review, [Matrix](/guides/matrix/) and
[Checks](/guides/design-checks/#the-whole-design) (`1` to `3`). **Compare** in the bottom bar holds
the screen against an earlier version, the implementation or its
[variants](/guides/directions/).

## Export comments

This section is about screenshots; a design's comments are exported the same way. To take open feedback to a pull request or an issue, choose the **Export comments** icon
at the top of the right panel's **Comments** tab, or press `e`. The open and reopened comments made on the
revision you are reviewing are chosen; comments from earlier revisions are under **From
earlier revisions**, chosen only if you tick them, since they were made on an older
screenshot. Fixed and resolved comments are never exported.

The preview shows the report as Markdown, or as a pull request shows it, and says what
leaves Beetle Design: only this text, when you paste it. **Copy Markdown** puts it on the
clipboard; paste it into the pull request or issue yourself. When the browser does not
allow the clipboard, **Download .md** saves it as a file. Nothing in the review changes.

Each comment names its author and has a reference such as `BD-3f9a6c21d0` that never changes, so you can
recognise it in a later report, and a link that opens that comment in Beetle Design, on the
revision it was made on. People need access to this installation to open the links. A comment
whose revision is gone is exported without a link. Mentions, links and images in a comment
are kept as plain text, so the report notifies nobody.

A design's **Comments** tab has the same icon and key. It lists the design's open and reopened
comments, grouped by screen and state, component or Stylesheet page; those made on the version on
screen are chosen, and the others are under **From other versions**. On a variant it lists that
variant's. In a project with both, each side exports only its own comments.

## Keys

Every action has a single-key shortcut, such as `j` for the next case and `a` for Approve. The
full list, and how to turn them off or change them, is in
[keyboard and accessibility](/guides/keyboard-accessibility/).

Your surround, size, comparison and the dock's pin are
remembered in this browser, and so are the theme you chose, having seen the guide, Show labels
and your keyboard shortcuts.
Until you choose a theme, Beetle Design follows your system's light or dark setting.

## When something is wrong

- **No screenshot for this case** lists the skins and viewports the case list expected.
- **The image could not be loaded** names the file: it did not load or is not a valid image. The
  rest of the revision still works.
- **No case "…" in this revision**: the link names a case this revision does not have,
  perhaps from another revision. **Open the first case** starts again.
- **Nothing to review**: the project or revision does not exist. Check the link.
- **… was not saved**: a decision, Resolve or Reopen did not reach the installation. The banner
  says why and what the case still is; **Try again** sends it again. A comment that was not
  saved stays in the comment box.
- **The review was changed outside this browser**: an agent or another browser wrote the
  review. Review checks when the window regains focus and every 30 seconds; **Reload** reads
  it again, and a comment you are writing is kept.
- **Beetle Design is not answering**: press **Retry** once the installation is back.
- **The comments could not be read** in the Comments tab: press **Retry**. The screenshots still work.
- **The review could not be loaded**: press **Retry**; the line under it says why.
