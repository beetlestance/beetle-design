# Decision 017: Upload a bundle unpacks the .zip in the page

Status: accepted, 13 December 2026. Implements **Upload a bundle** from
[app-states](https://github.com/beetlestance/beetle-design/blob/a60301f1644fccc36f710ef3f70c3b056c9dc5d5/docs/plans/active/app-states.md) and the upload steps in
[foundations](https://github.com/beetlestance/beetle-design/blob/a60301f1644fccc36f710ef3f70c3b056c9dc5d5/docs/plans/active/foundations.md).
Sending is amended by [decision 018](018-upload-batches.md): small files go several to a
request, four requests in flight, so the page holds a few batches rather than one file.

## Decision

- The browser reads the .zip itself and sends the files through the **same upload
  routes** a push uses: start, chunks of at most 8 MiB, seal, poll. The server never
  receives or unpacks an archive.
- `/api/v1/uploads` takes **either credential**, as review.json does
  ([decision 016](016-one-review-per-project.md)). A request with `Authorization` must
  carry the push token and never falls back to a cookie. A request with a cookie and no
  `Authorization` needs a session, and its writes need CSRF and the exact `Origin`. A
  request with neither still answers `token_required`.
- The reader is about 400 lines in `web/src/features/home/upload`, with no dependency:
  it reads the central directory, then each entry by byte range from the `File`;
  inflates with the browser's `DecompressionStream('deflate-raw')`; checks CRC-32; and
  hashes with `crypto.subtle`. Memory holds one file at a time: files are unpacked once
  to hash and again to send.
- It refuses, with a sentence, before anything is sent: encryption, methods other than
  stored and deflate, ZIP64, split archives, symbolic links and other non-regular
  entries, absolute paths, drive letters, backslashes, control characters, empty, `.` or
  `..` segments, names twice (in any case), a file where a folder is, local and central
  names that differ, entries that overlap, empty files, more than 50,000 entries or
  40,001 files, a file over 40 MiB, over 4 GiB in all, and a ratio over 200:1 above
  1 MiB. Inflating stops as soon as output passes the size the directory gave.
- A bundle may sit inside one top folder; `__MACOSX/` and `.DS_Store` are skipped.

## Why

The server-side option means a new archive parser on the backend, the most exposed
code in the product, plus a new streamed body route past nginx's 9 MiB request limit
and the 5-minute request timeout. In the page, a hostile archive can only cost the tab
that opened it, and everything the server accepts still passes every check a push
meets: file list, chunk hashes, manifest, PNG headers, full decode. Foundations already
said the server never unpacks an archive.

No zip library: the popular ones either load the whole archive, leave limits to the
caller, or bring their own inflater. The format subset a bundle needs (stored and
deflate, no ZIP64) is small, and the browser ships a vetted inflater.

One URL keeps a single upload protocol. A browser cannot send `Authorization` to
another origin without CORS, which the installation never allows; and a cross-site
write with the cookie fails the session's CSRF, `Origin` and `Sec-Fetch-Site` checks.

## Alternatives

- Stream the .zip to a session route and unpack it on the server: rejected above.
- A zip library in the page (fflate, zip.js): rejected; more code than the subset needs.
- Separate `/api/v1/browser/uploads` routes: rejected; two names for one protocol.

## Consequences

Uploads need a browser with `DecompressionStream` (Chrome 103, Firefox 113, Safari
16.4). A ZIP64 archive or a bundle over 4 GiB goes through `push`. A tab closed
mid-upload leaves an open upload under **Uploads**, which expires after 24 hours.

## Review triggers

Revisit if bundles routinely pass 4 GiB, or if a client needs to upload a .zip
without a browser.
