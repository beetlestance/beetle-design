---
title: Compare a design with what was built
description: Keep a live design and screenshots of its implementation in one project, and review one against the other.
sidebar:
  order: 6
---

A project can hold both a live design and screenshots of the product built from it. The
**Design | Implementation** switch beside the screens then moves between them, in Review, Matrix and
Checks. Switching keeps your place: the same screen, state, skin and viewport on the other side.

## Put both in one project

Import the screenshots into the design's project, by its id:

```sh
curl -fsS -H "Authorization: Bearer $BEETLE_DESIGN_TOKEN" -H 'Content-Type: application/zip' \
  --data-binary @my-bundle.zip 'http://127.0.0.1:4570/api/v1/imports/bundle?project=<id>'
```

Add `&design=v3` to say which version of the design was built. The comparison then uses that version, also after a
later one is approved.

Or start from the screenshots, and let an [agent](/guides/connect-agent/) create the design in their
project. You need to be an Admin of the project.

## Approve

**Approve** in the design's Review approves the state on view, on a named version. A screen is approved when every one
of its states is. A later change to one state leaves the others' approvals standing.

## Hand a version to whoever builds it

In the design's Review, open the version menu and choose **Hand off** under a named version. It shows
which screens are approved:

- **Approved**: at this version, or earlier with nothing changed since.
- **Changed since approval**: approved earlier, and its markup, or a token, style or content file, is different now.
  Approve it again to hand it off.
- **Not decided**, **Changes requested**, **Fixed, check it** or **Changed since approval**: left out, unless you tick
  **Include the screens not approved**. They are then marked everywhere in the handoff.

**Notes for the builder** names what the product's own code has to handle for the content on the screens being handed
off, which the design's styles cannot: initials, "1 member", number, money and date formats and missing values. With no
screen chosen it covers all of them. The `.zip` says each note in full, with its fields, in `README.md` and in
`handoff.json`.

**Download .zip** gives a `README.md` to start from, every screen live in `preview.html`, the screens as data in `handoff.json`, the tokens as CSS, and the
version's own markup, styles, content schema and fixtures. Open comments go with it, without names. It is a
specification to build from, not code to ship. [Build from a handoff](/guides/build-from-handoff/) is for whoever receives it.

An agent does not need the .zip. Copy the sentence under **Or tell an agent**; it reads the same over
[MCP](/guides/connect-agent/) with the tool `read_handoff`. Over HTTP it is
`GET /api/v1/projects/<id>/design/versions/v3/handoff.zip`, with a token that has **read**.

## Name cases after the design

Name each case after its screen and state, and the rest pairs by itself:

| In the design | In the bundle |
| --- | --- |
| Screen `inbox`, state `menu-open` | Case `inbox.menu-open` (`inbox:menu-open` and `inbox--menu-open` work too) |
| Skin `dark` | Skin `dark` |
| Viewport `phone` | Viewport `phone` |

A case named only `inbox` is the screen's default state.

## What is missing

The side panel, Matrix and Checks (under its list) say what one side lacks:

- **No screenshot**: the design has the state, and the bundle has no case for it. The app cannot tell
  whether the state is built.
- **Not captured**: the case has no screenshot in that skin and viewport.
- **Not in the design**: the bundle has a case that the design does not.

## Compare with design

In the implementation's Review, choose the **Compare with design** icon in the bar at the bottom;
choose it again to stop. The live page and the screenshot
show at the same size, one above the other in a window narrower than a desktop's:

- **Beside**: one next to the other.
- **Alone**: the screenshot by itself.
- **Swipe**: drag the line, press where it should go, use the arrow keys, or move the slider above the bar.
- **Opacity**: fade the screenshot over the design, with the slider above the bar.

**Difference** is off here: the design is a live page, not a picture, so its pixels cannot be compared.
The skin is the **Theme** menu of the left panel, and both sides follow it.

To compare another state, choose it in the menu above the design. Both sides go to it, at the same
skin and viewport. A state with no screenshot is marked **no screenshot**: the design still shows,
with **No screenshot** beside it where the screenshot would be, also in Swipe and Opacity. A
skin or viewport with no screenshot says **Not captured** the same way. Previous and next (`k` and `j`, or the left and
right arrow keys; on the swipe line, the arrows move the line) go through every state and keep
comparing, and findings and **Approve** work as usual.

A comment belongs to the picture you pin it on. While comparing, the **Comments** tab and the counts take
both: comments on the design are under **Design**, those on the screenshot under **Implementation**.
Otherwise each side shows only its own.

`b` changes between the modes, `s` and `v` change the skin and viewport, and Escape goes back. The version
of the design is the one the screenshots were built from, if their upload said so, and the caption tells you when a
newer one was approved since. Otherwise it is the one approved for the screen, or the newest named one. Choose another
above the page.

You judge the difference: real data and fonts never match a design exactly, so Beetle Design gives no
automatic verdict. Comments and decisions stay with their side, and approving the implementation does
not approve the design.

## When a screenshot does not pair

The same id always means the same comparison; nothing is paired or corrected by hand. Name each
screenshot's case `screen.state` and use the design's skin and viewport ids. One that is not named
so shows as **Not in the design**, with its id: fix the name and upload again.
