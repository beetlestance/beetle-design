# Documentation map

Internal docs for people and agents changing the code. User documentation lives in
[site/](../site/src/content/docs) and ships with the installation at `/docs/`.

| Path | Answers |
| --- | --- |
| [system/](system/README.md) | What is built now, one doc per area |
| [system/design-structure.md](system/design-structure.md) | How a design's files are laid out |
| [decisions.md](decisions.md) | The choices that still constrain the code |
| [plans/](plans/README.md) | Roadmap, backlog and plans not yet built |
| [design/](design/README.md) | What the interface should look like (reference screenshots) |

## Rules

- A change updates the system doc of the area it affects and the [changelog](../CHANGELOG.md)
  in the same commit. Nothing else.
- No decision files, evidence files or status reports. A decision that changes is edited in
  `decisions.md`; a measurement worth keeping is one line in the system doc.
- A shipped plan is deleted; its behaviour goes into `system/` and the changelog.
- Write current behaviour, contracts and file locations; no history or essays. Say each fact
  once and link to it elsewhere.
