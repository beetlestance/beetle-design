# Backlog

Open work that is not on the [roadmap](roadmap.md), one line each. Shipped behaviour is in [system](../system/README.md).

## Work

- Designs: a comment on a list row cannot be told from one on another row of the list; `GET …/design/review`
  is not paginated.
- Break UI: an answer to a finding that stands for several fields covers only the field it names.
- Access: a service account cannot create a project (a CI's first upload needs it to exist);
  organisations and members are changed in the browser only (a command and an MCP tool list
  organisations).
- Contracts generator: no references between schemas, so the review answer keeps its own copy of a comment and each new
  field must be added to both.
- Contracts generator: `uniqueItems` on items without a `type` emits a broken import.
- A handoff's tokens in other formats, such as the Design Tokens Community Group's, once someone needs one: tokens here
  have no types, so each value's would have to be guessed.
- A comment from an earlier version has a small picture only when its screenshot or part is gone; on a design, one
  that moved has a link to see it as it was, and one still in place has neither.
