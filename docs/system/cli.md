# The beetle-design command

A client of the [HTTP API](api.md) for people, agents and CI, with the caller's token and never a
second path to the data. Code: `cli/src/`; built by `tools/build-cli.ts` into one file for Node 22 or
later with nothing to install; served by `adapters/http/cli-routes.ts`.

`GET /api/v1/cli` is public: the file is this repository's code and holds only the address programs
reach the installation at, written in at startup (`bootstrap/cli-file.ts`), so its version always
matches. A missing file stops startup. `beetle-design update` replaces itself with it.

Each release also carries the file as `beetle-design.mjs`, copied out of the released backend image with
no address in it, so the first `login` must name one. The formula in
[beetlestance/homebrew-tap](https://github.com/beetlestance/homebrew-tap) installs that file and runs it
with Homebrew's Node ([release](release.md#homebrew)). A command that Homebrew installed (its real path is
in `Cellar`) never replaces itself: `update` names `brew upgrade`. `status` says when the command and the
installation have different versions.

## Commands

| Kind | Commands |
| --- | --- |
| One request each | An entry in `commands.ts` for every operation a token may use. The method and path come from `contracts/operations.json`; path parameters are arguments, query options and the body's top fields are options, and `--data` takes a whole body (JSON, `@file`, `-`). `cli/src/coverage.ts` fails the build when an operation has no command |
| One request and files here | [`sync`](#sync) |
| Several requests | `push`, `design create`, `design pull`, `design cat`, `design put`, `design checks`, `status` |
| Browser only | Organisations' changes, members, moving a project, tokens, service accounts, sessions, audit, installation and removal take no token ([permissions](security.md#personal-access-tokens)). Their commands name the page and exit 3 |
| Anything else | `api <METHOD> <path>` |

- **Directions**: `directions`, `direction show|start|close`, and `--direction <id>` on the design
  commands that read or edit files, lock screens or comment ([directions](designs.md#directions)).
  Using and removing one are browser only.
- **`push`** sends a .zip through [imports](imports.md), read from disk as it is sent, or a bundle
  folder through the [upload steps](uploads.md#steps) (only files not yet stored, batches, four in
  flight, three attempts on a lost connection), then polls until it is published or refused.
  `--organisation <id>` says where a new project goes (`organisations` lists them), as on
  `design create`.
- **`design create`** skips hidden trees and enforces the design limits while reading the folder
  (10,000 files, 1 MiB per file and 16 MiB in total, including base64 expansion). It refuses invalid UTF-8
  in text files. **`design pull`** checks the full files response and unique paths before writing.
  It creates a missing destination, requires an empty readable directory and creates every file
  exclusively. A file that appears during the pull stops the command and keeps its contents.
  **`design put`** adds or replaces one file as one checkpoint on the head it read, so a head
  that moved meanwhile is refused.
- **`design checks [version]`** prints [what the Checks page lists](web.md#checks) for a version (`head`
  unless given): a line of totals, then each problem with its severity, words, screen, states, number of
  places and element address or file and line. `--direction <id>` as on its neighbours; `--json` prints the
  validated API answer. When the list is truncated, the summary supplies severity counts over the
  whole list. States with no kept result are counted apart and the list is called incomplete; nothing is
  drawn for the answer. Problems do not change the exit code.
- Answers are JSON on standard output, everything else on standard error. Exit 0 done, 1 refused or
  not reached, 2 written wrongly, 3 sign in first.

## Sync

`sync [folder] [--dry-run] [--version v30] [--only tokens|components]` (`sync.ts`, `sync-folder.ts`) keeps the
[files an app takes](designs.md#the-files-an-app-takes) as the approved design has them. It sums the folder's
files as they are now, sends those sums, and writes each file that differs or is missing. No lock, script or other
file is written. `--only tokens` keeps to `tokens.css` and asks as a command did before there were component
files; `--only components` keeps to `components/<name>.css`. Against an installation from before them, only
`--only tokens` works, and the command says so.

- The folder: the argument, else `folder` in `.beetle-design` (read from that file's folder, and refused outside
  it), else `design` there, or here with no `.beetle-design`. `init` does not write `folder`.
- CRLF is read as LF before summing, so a checkout that converts line endings is not "edited here".
- Each line, on standard error, is `<path>: <what>`: `missing`, `edited here`, `from v30, changed in v31`,
  `from v31, not v30’s` (with `--version`), `from v31, in an older format`, `no longer in the design`,
  `not the design’s`. A file that matches is not named. The answer on standard output is
  `{ version, folder, dryRun, differences, files: [{ path, says, action }] }`.
- Removed: only a `tokens.css` or `components/<name>.css` whose sum a named version has at that path, and that the
  asked version lacks. Every other file is named and left, and does not count as a difference. Hidden files are
  not looked at.
- `--dry-run` writes nothing and exits 1 when a file would be written or removed: the line for CI, with
  `BEETLE_DESIGN_URL`, `BEETLE_DESIGN_TOKEN` (a token with **read**) and the project.
- A link that leads out of the folder, or nowhere, is refused before anything is written.

## Address, project and token

In order: the option, the environment (`BEETLE_DESIGN_URL`, `BEETLE_DESIGN_PROJECT`), the nearest
`.beetle-design` upwards (`{ server, project }`, written by `init`, and `folder` for [`sync`](#sync); one holding a token is refused),
the installation last signed in to, the one that served the file.

An address starts with `https://`. `http://` is taken only for this computer and for a name without a dot,
such as `http://beetle-design-web:8080` from a pipeline on the same container network. A service account's
provider token goes in `BEETLE_DESIGN_TOKEN` like any other.

- **`login`** is the [MCP sign-in](security.md#mcp-sign-in-oauth-21): registration, PKCE and a return
  to a free port on `127.0.0.1`, with `state` and `iss` checked. The person picks the permissions; the
  token is an ordinary one named "Beetle Design command · MCP". The client id is kept, so signing in
  again registers nothing. `--token` keeps one from standard input instead.
- **Kept** in `~/.config/beetle-design/cli.json` (`XDG_CONFIG_HOME` respected), mode 0600 in a 0700
  folder, one token per installation, written beside the file and moved into place.
- **Sent** only to the installation it is for, over HTTPS or to this computer, and never along a
  redirect. `BEETLE_DESIGN_TOKEN` is not sent to an address that only a `.beetle-design` file names,
  since a repository may come from anyone.
- `logout` forgets the token on this computer; it is revoked on the tokens page.
