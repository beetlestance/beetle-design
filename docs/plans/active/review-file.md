# Review file

Status: active, approved 13 December 2026. Part of phase D0 ([viewer plan](viewer.md)).
Reasoning in [decision 011](../../decisions/011-review-comments-as-agent-tasks.md).

## Outcome

Every decision and comment a reviewer makes is a task an agent can read and resolve in
one pass. The reviewer then checks only what the agent says it fixed. Review rounds with
an agent take one batch instead of a long conversation.

## File

`review.json` is the exchange format for a revision's review. The installation keeps the
review state and serves it as this file through `GET` and `PUT
/api/projects/{p}/revisions/{r}/review.json` with `ETag` and `If-Match`; `beetle-design
review pull` writes it next to the bundle, where it can be committed, diffed and read by
any agent in the repository, and `review push` sends an agent's changes back
([decision 014](../../decisions/014-review-state-in-the-installation.md)). JSON Schema
2020-12, shipped with the viewer.

```json
{
  "version": 2,
  "product": "Beetle Lab",
  "cases": {
    "engines-unavailable": {
      "decision": "changes",
      "decidedAt": "2026-12-13T10:20:00Z",
      "decidedOn": { "revision": "7f3a…", "shots": { "scarab:engines-unavailable-desktop": "4f4bd76fa23e8410…" } },
      "comments": [
        {
          "id": "c-01HF3…",
          "at": "2026-12-13T10:20:00Z",
          "revision": "7f3a…",
          "shot": "scarab:engines-unavailable-desktop",
          "sha256": "4f4bd76fa23e8410…",
          "pin": { "x": 412, "y": 384 },
          "text": "Unavailable should read as a warning, not success.",
          "status": "fixed",
          "resolution": { "revision": "9b1c0d2e", "note": "Status uses the warning tone in both skins.", "at": "2026-12-13T11:02:00Z" }
        }
      ]
    }
  }
}
```

| Field | Meaning |
| --- | --- |
| `decision` | `approved`, `changes` or absent (not reviewed) |
| `decidedOn` | The revision id the decision was made on and the case's shots in it; set by the installation |
| `revision`, `shot`, `sha256` | Exactly what the reviewer saw when commenting; `revision` is the installation's revision id (32 hex), its label is looked up |
| `pin` | Optional point in screenshot pixels |
| `status` | `open`, `fixed`, `resolved`, `reopened` |
| `resolution` | Set by the agent: the revision with the fix (written as label or id, stored as the id) and a one-line note |

## Lifecycle

```text
open ──agent──▶ fixed (revision, note) ──reviewer──▶ resolved
  ▲                       │
  └──── reopened ◀────────┘ reviewer
```

| Who | May change |
| --- | --- |
| Reviewer (viewer) | Add comments; set decision; `fixed` → `resolved` or `reopened` |
| Agent (file edit) | `open` or `reopened` → `fixed`, with `resolution`; never adds decisions, never resolves |

A request for changes needs at least one comment. Approving a case with open comments
asks for confirmation.

## Checks on load

The viewer compares each comment with the current bundle:

| Condition | Shown as |
| --- | --- |
| Comment `fixed` and the shot's SHA-256 in the resolution's revision differs | **Fixed, waiting for you**: first in the queue |
| Comment `fixed` but that SHA-256 is the one commented on | **Fixed, but the screenshot in revision X is the one this comment was made on**: flagged for attention |
| Comment `open` and the SHA-256 changed | **Changed since comment**: the reviewer may already be done |
| Shot no longer in the bundle | **Shot removed**: kept, with the last known screenshot reference |

A file that fails the schema is refused with the reason; the viewer never rewrites
an invalid file.

## Agent instructions

The viewer offers a short instruction text an agent can be given: read `review.json`,
take every comment with status `open` or `reopened`, fix it, set `status: fixed` with
`resolution.revision` and a one-line `resolution.note`, and change nothing else. D5 adds
the same operations as an HTTP and MCP API on the installation's review state.

## Open points

- Several reviewers: every decision and comment records its actor (`admin`, `token:ci`)
  from version 1; named people arrive with accounts.
- A reviewer and an agent writing at once: the installation refuses a `PUT` whose
  `If-Match` is not the current version, and the viewer shows that the review changed.
