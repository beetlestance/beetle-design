# cli

The `beetle-design` command: a client of the public HTTP API with the caller's token, never a second
path to the data. `tools/build-cli.ts` bundles it into one file, `dist/cli.mjs`; the backend serves it
at `GET /api/v1/cli` with the installation's address written in, and each release carries it without one for Homebrew. Behaviour: [cli](../docs/system/cli.md).

- `main.ts`: reads the arguments, runs a command, prints the answer; every failure ends here.
- `commands.ts`: one entry per API operation. `coverage.ts` fails the build when an operation of
  `contracts/operations.json` has no entry. `comment-commands.ts` holds those on a design's comments.
- `call.ts`: an entry's arguments as one HTTP request. `http.ts`: sends it with the token.
- `settings.ts`: which installation, project and token; where they are kept.
- `update.ts`: replacing itself with the installation's version, or naming Homebrew's way.
- `login.ts`: the browser sign-in (OAuth 2.1, PKCE), and `logout`.
- `push.ts`, `bundle-folder.ts`: screenshots, as a .zip or a bundle folder.
- `design-folder.ts`: a design's files to and from a folder.
- `design-checks.ts`: what a version's Checks page lists, read and printed.
- `sync.ts`, `sync-folder.ts`: the files an app takes from the approved design, compared and written.
- `help.ts`: help, written from the same entries.
