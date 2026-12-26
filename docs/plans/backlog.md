# Backlog

Open work that is not on the [roadmap](roadmap.md), one line each. Shipped behaviour is in [system](../system/README.md).

## Work

- Designs: `GET …/design/review` is not paginated.
- Contracts generator: no references between schemas, so the review answer keeps its own copy of a comment and each new
  field must be added to both.
- Contracts generator: `uniqueItems` on items without a `type` emits a broken import.
