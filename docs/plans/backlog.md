# Backlog

Open work that is not on the [roadmap](roadmap.md), one line each. Shipped behaviour is in [system](../system/README.md).

## Work

- Compare between two versions says "No visible difference" where only words differ: the live measure looks at boxes and styles, not text.
- The screenshot board in Review and the Matrix grid jump 24 px when Show labels is turned on or off.
- Some of the motion in the live app still has faults. Go through each move and fix it, after the design's own files are clean and Drift is built.
- A project's own checks: designers add rules of their own to one project, such as "a message alone in a panel is centred". Checks lists them beside the standard ones and marks them as the project's; no other project gets them. The first ready-made ones: controls, rows and blocks written by hand (removed from Checks for everyone in 0.91.0).
- Opening the design of a project that does not exist asks the server again every 1.5 seconds. It should say so once and stop.
- Saving gives every tag a `data-id`, also `bd-slot`, `bd-part` and `style`, which nobody can point at. That puts random ids into clean files.
