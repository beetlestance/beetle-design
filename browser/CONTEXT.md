# browser

Checks that need a real browser and a running installation: axe, keyboard paths and
screenshots of every screen ([browser checks](../docs/system/browser-checks.md)). Playwright
and `@axe-core/playwright` are root dev dependencies, pinned exactly. Not shipped in an image.

- `playwright.config.ts`: projects `session` (one browser session, `session.setup.ts`),
  `a11y` (`checks/a11y.spec.ts`, `checks/keyboard.spec.ts`, `checks/verify-*.spec.ts` with the
  in-page measurements in `checks/inspect.ts`), `visual`
  (`checks/visual.spec.ts`) and `measure` (`measure/`, run only by `npm run measure:matrix`;
  in-page probes in `measure/probe.ts`).
- `screens.ts`: every screen and open state, and how to wait until it is settled. Add a
  screen here and every check visits it. `comments.ts` answers a screen's reads of the
  sample's review with synthetic comments (`prepare`), leaving the installation unchanged.
- `baselines/`: committed screenshots, rendered in the pinned container only.
- `run.sh`: runs a command in the Playwright container pinned by digest (linux/amd64, host
  network). Never install browsers on the machine; never take baselines outside it.
- Output goes to `dist/browser/` (report, results, session); it is never committed.
- `screen-readers/`: VoiceOver and NVDA runs through Guidepup, with their own config (built
  backend and `vite preview`, no Docker), only in `.github/workflows/screen-readers.yml`.
- Not in Vitest: these need the Compose stack. Run `browser/run.sh npm run a11y` or
  `npm run visual` against it.
