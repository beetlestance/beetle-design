# web

The browser app, served by Nginx in the `web` image. React 19, React Router 7, TanStack
Query 5, Geist from `@fontsource-variable/geist`. No Node APIs (architecture check).

- Layout: `src/app` (router, query client, API client), `src/features/<name>`,
  `src/components` (shared chrome), `src/styles` (tokens, then app styles), `container/`
  (Nginx config and security headers; `/docs/` serves the built `site/` with its own CSP).
- Inputs: `/api/v1` only, through `getJson`, which checks every body with the contract's
  precompiled check; nothing unchecked reaches a view.
- Chrome is neutral grey ([decision 012](../docs/decisions/012-neutral-viewer-chrome.md));
  colour is for status only, amber for the mark only. Components use tokens, never hex.
- States follow [app-states](../docs/plans/active/app-states.md): no loading line before
  400 ms; an unreachable installation is a banner with Retry, never an empty list.
- Review (`src/features/review`): the model (`model.ts`) is built once per revision; the
  case and shot live in the URL, view choices in `localStorage`. Images only by hash.
- Test: `npx vitest run web`.
