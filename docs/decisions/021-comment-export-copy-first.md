# Decision 021: Comment export copies Markdown first; publishing comes later

Status: accepted, 16 December 2026. Plan: [comment export](https://github.com/beetlestance/beetle-design/blob/e241ba6a5d5b4b3acfa2c155aa92e3b7d3dca025/docs/plans/active/comment-export.md)
(retired; built as [comment export](../system/comment-export.md)).
Chosen from the D1 prototype (option A over option B).

## Decision

- D1 exports review comments as one Markdown report that the reviewer copies or downloads
  and posts through the destination's own interface. The installation writes nothing to
  any outside service.
- **Direct publishing is deferred, not dropped.** Posting the report to a pull request or
  issue from Beetle Design (a GitHub App installation, choose a destination, confirm the
  exact payload, update the earlier comment on the next export) is on the roadmap under
  **After the core phases**. Its plan starts from option B of the D1 prototype and the
  open points in the comment export plan.

## Why

Copying gives reviewers the whole outcome, feedback in the thread where the code is
discussed, with no credentials, no outbound writes and nothing to support per provider.
Publishing needs an app registration on the installation, stored provider credentials,
retry and duplicate handling when a response is lost, and a choice of providers. That
work is worth doing once the review workflow itself is complete.
