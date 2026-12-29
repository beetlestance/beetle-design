# Backlog

Open work that is not on the [roadmap](roadmap.md), one line each. Shipped behaviour is in [system](../system/README.md).

## Work

- Motion left to decide: what arrives while Home opens a project still loading appears where it is
  during the slide; the Matrix's cells take a new zoom at once.
- A project's own checks: designers add rules of their own to one project, such as "a message alone in a panel is centred". Checks lists them beside the standard ones and marks them as the project's; no other project gets them. The first ready-made ones: controls, rows and blocks written by hand (removed from Checks for everyone in 0.91.0).
- `web/frame/seen-interactions.ts` still holds the reading of hover, focus and press rules, which nothing calls since a comparison counts only what can be seen; take it out, keeping `readBoxes`.
