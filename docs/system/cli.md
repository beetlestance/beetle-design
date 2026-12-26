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
| Several requests | `push`, `design create`, `design pull`, `design cat`, `design put`, `status` |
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
- **`design create`** sends every file of a folder, hidden files and folders aside; a file that is not UTF-8 is refused, as it would
  be changed on the way. **`design pull`** writes to an empty folder only, and only paths a design may
  hold. **`design put`** adds or replaces one file as one checkpoint on the head it read, so a head
  that moved meanwhile is refused.
- Answers are JSON on standard output, everything else on standard error. Exit 0 done, 1 refused or
  not reached, 2 written wrongly, 3 sign in first.

## Address, project and token

In order: the option, the environment (`BEETLE_DESIGN_URL`, `BEETLE_DESIGN_PROJECT`), the nearest
`.beetle-design` upwards (`{ server, project }`, written by `init`; one holding a token is refused),
the installation last signed in to, the one that served the file.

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
