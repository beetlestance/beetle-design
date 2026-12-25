---
title: Use the command line
description: Sign in from a terminal, push screenshots and work with a design's files using the beetle-design command.
sidebar:
  order: 12
---

`beetle-design` does from a terminal what the HTTP API does: push screenshots, create and edit designs, read reviews and
download handoffs. It sends files straight from disk, which suits CI and AI agents. It needs Node 22 or later.

## Install

With [Homebrew](https://brew.sh), which also brings Node:

```sh
brew install beetlestance/tap/beetle-design
beetle-design login http://127.0.0.1:4570
```

Give the address of your installation the first time; the command remembers it. `brew upgrade beetle-design` updates it.

Without Homebrew, such as in CI, download it from your own installation. Its version then always matches, and it already
knows the address:

```sh
mkdir -p ~/.local/bin
curl -fsS http://127.0.0.1:4570/api/v1/cli -o ~/.local/bin/beetle-design
chmod +x ~/.local/bin/beetle-design
beetle-design status
```

If the shell does not find it, add `~/.local/bin` to your `PATH`. After an upgrade of the installation, run
`beetle-design update`. `beetle-design status` says when the two versions differ.

## Sign in

```sh
beetle-design login
```

Your browser opens a page that asks what the command may do. Tick **Upload** if you want to push screenshots, then
approve. The token is kept in your home folder, lasts 30 days and is listed under **Your tokens**, where you can revoke
it.

If a proxy with its own sign-in stands before the installation, use the address programs reach it at:
`beetle-design login https://design.private.example.com`.

In CI, set `BEETLE_DESIGN_URL` and `BEETLE_DESIGN_TOKEN` instead. [Create the token](/guides/push-token/) with only the
permissions the job needs.

## Name the project once

```sh
beetle-design init --project shop-app
```

This writes `.beetle-design` with the address and the project, so commands in this folder need no `--project`. It holds
no secret; commit it.

## Push screenshots

```sh
beetle-design push ./my-bundle                    # a bundle folder
beetle-design push my-bundle.zip --dry-run        # check only
beetle-design push results.zip --format playwright
beetle-design push ./my-bundle --design v3        # built from version v3 of the project's design
```

It waits until the screenshots are published, and says why when they are refused.

A new project goes into the oldest organisation you are an Admin of. `--organisation <id>` on
`push` or `design create` chooses another; `beetle-design organisations` lists the ids.

## Work with a design's files

```sh
beetle-design design create ./design              # a folder with design.json in it
beetle-design design cat screens/inbox.html --lines 1-40
beetle-design design put styles/fonts.css fonts.css
beetle-design design pull ./copy                  # into an empty folder
```

`put` adds the file, or replaces the one there, as one checkpoint. For smaller changes, `design edit` changes one token,
attribute or element.

A direction is a named alternative to the design. `beetle-design direction start --name Quieter
--sentence "Fewer borders, so tasks stand out."` answers its id; `--direction <id>` then makes
`design outline`, `edit`, `pull`, `cat` and `put` work on it and leave the design as it is.
`beetle-design directions` lists them.

## Everything else

`beetle-design --help` lists every command, and `beetle-design <command> --help` says what one takes. Members, tokens,
the audit list and removing a project need a signed-in browser; their commands say which page to open.
