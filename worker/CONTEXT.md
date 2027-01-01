# Rendering worker

One job per Unix socket connection. The backend owns scheduling, access, version selection,
result persistence and live events. The worker has no database credentials or IP network.
It uses the shared contracts and the public renderer entry in web.

- `src/main.ts` owns the socket and opens each job's sessions.
- `src/turns.ts` decides whose turn it is on the pages; `src/pages.ts` owns the browser's lifetime; `src/lanes.ts` shares a job's sessions between its drawings.
- `src/by-source.ts` asks for saved answers and sorts a comparison's states by what their drawings read, without a page.
- `src/compare.ts` tells the sorted states first, then draws those that may differ in batches.
- `src/inputs.ts` validates design files and derives the same result stamps as the viewer.
- `src/analysis.ts` shares drawings between Checks and Styles in use after comparison or on request.
- `src/measurements.ts` bounds baseline findings and geometry by serialized size.
- `src/check-cache.ts` stores validated Checks and Styles in use by exact frame inputs on disk.
- `src/sweep.ts` requests missing results after save, several screens and drawings at once.
- `src/list.ts` answers with what Checks lists: the driver page puts it together from kept results and draws nothing. The last four are kept in memory.
- `src/break.ts` reuses baseline measurements and runs altered fixtures on demand, on several pages at once.
- `src/surface.ts` keys original captures for both comparison and previews, by what a drawing can read of its version (web's `drawnFrom.ts`).
- `src/preview.ts` prepares current drawings and marked findings, and serves saved previews.
- `src/thumbnails.ts` keeps the byte-limited SQLite address index and scaled PNGs.
- `src/chrome.ts` runs sandboxed Chromium Headless Shell over inherited pipes, with a browser context for each page. A page whose task failed loses its context before it is used again.
- `src/meter.ts` times the parts of each job and logs them ([what they mean](../docs/system/services.md#where-a-job-spends-its-time)).
- `src/images.ts` holds the private, byte-limited PNG cache and the pixel tolerance.
- `../tools/build-worker.ts` bundles the Node entry and the offline driver into dist/worker.
  The driver uses `web/driver.ts` and the restricted `web/frame/worker.ts` page.

Use the worker image with Compose. Keep the browser sandbox enabled. The container has a
private cache volume and shares only the socket directory with the backend.
The image records the bundled browser product in `/app/chromium.product` for
cache reads before first launch. An explicit `CHROME` bypasses this file. To develop on
Linux, build with `npm run build:worker`, set `BEETLE_DESIGN_RENDER_SOCKET` to the same
private path in both processes and set `RENDER_CACHE` to a writable SQLite path. Set
`CHROME` to the Headless Shell binary and `FONT_MANIFEST` to a sorted SHA-256 listing of the
installed fonts. Run `node dist/worker/main.js` as an unprivileged user in isolation.

The root renderer-seccomp.json comes from [Playwright](https://github.com/microsoft/playwright/blob/ae935a43d9e376e4759548f6b3c6905c7b282333/utils/docker/seccomp_profile.json)
with formatting adjusted and `chroot` allowed: the sandbox calls it inside its own user namespace,
and the container keeps no capability that would allow it. The profile also
returns ENOSYS for denied `clone3` calls so glibc can use `clone`.
See LICENSE.playwright for Apache 2.0 terms.
