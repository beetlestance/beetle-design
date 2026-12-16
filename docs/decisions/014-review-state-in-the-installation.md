# Decision 014: review state lives in the installation; review.json is the exchange

Status: accepted, 13 December 2026. Amends
[decision 011](011-review-comments-as-agent-tasks.md), which kept `review.json` next to
the bundle.

## Decision

Decisions and comments are stored in the installation's database
([decision 013](013-compose-installation.md)). `review.json` keeps its schema and stays
the format agents read and write:

- `GET` and `PUT /api/projects/{p}/revisions/{r}/review.json`, with `ETag` and
  `If-Match`: a write is refused if the review changed since it was read.
- `beetle-design review pull` writes the file next to the bundle in a repository, where
  an agent edits it; `beetle-design review push` sends the changes back.
- Every decision and comment records its actor (`admin`, `token:ci`).

## Why

A file beside the bundle worked while one person ran the viewer on one machine. An
installation reached by several people and by CI needs one place that serialises writes
and refuses stale ones. Keeping the file format keeps decision 011's value: an agent
still gets every open comment in one read and answers in one write.

## Alternatives

- Keep the file as the store inside the volume: rejected; agents on other machines cannot
  reach it, and concurrent writes need the database's guarantees anyway.
- Agents only through an API, no file: rejected for D0; the file works with any agent today.

## Consequences

The [review file plan](https://github.com/beetlestance/beetle-design/blob/a60301f1644fccc36f710ef3f70c3b056c9dc5d5/docs/plans/active/review-file.md) describes the file as exchanged,
not stored. D5's HTTP and MCP API adds operations on the same state.

## Review triggers

Revisit if agents need finer-grained writes than one whole file per revision.
