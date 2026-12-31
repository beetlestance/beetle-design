/* The part of the agents' skill about Play: presses, interactions, actors and flows. */
export const prototypeGuide = `## Prototype

A design can be used like the product. A control says only what the person did; \`interactions.json\` says where that
leads; \`flows.json\` says which presses make a journey and who goes through it.

### Presses

- \`press="open-message"\` on a use, \`data-press="open-message"\` on a plain element. A component passes its use’s on
  with \`data-press="prop:press"\`. For rows that press different things, take the name from the content:
  \`data-attr-press="key"\` on a use, \`data-attr-data-press="key"\` on an element; empty text means none.
- A \`<select>\` opens by itself: write its options, from the content. Picking a value presses: the option's own
  \`data-press\`, else the select's. Neither is needed when the pick changes only what the list shows.
- Name a press for what the person does: \`add-project\`, \`delete-comment\`, \`sign-in\`. Not the element
  (\`button-2\`) and not the screen it happens to open (\`goto-settings\`): the same press may lead elsewhere in
  another state. One action has one name everywhere. Rename with \`renamePress\`, never file by file.

### Interactions

\`interactions.json\` at the top holds what is the same on every screen, \`screens/<id>/interactions.json\` one
screen’s: \`"on"\` for all its states and \`"states": { "<state>": { "on": … } }\` for one. The state’s rule wins, then
the screen’s, then the design’s; \`null\` switches off an inherited one. Example, on the inbox:

\`{ "on": { "clear-all": { "target": "empty" } } }\`

- \`target\` is a state of this screen, \`screen.state\`, or \`back\`: where the person was before. At the top, only
  \`screen.state\` or \`back\`.
- A menu, a dialog or a toggle that opens over whatever is on view: \`{ "add": ["model-menu"] }\` lays that state's
  own \`show\` and \`data\` over the state on view, \`{ "remove": ["model-menu"] }\` takes them off, and a pick does
  both: \`{ "add": ["sonnet"], "remove": ["model-menu"] }\`. In a screen's \`interactions.json\` only, in place of
  \`target\`. Write one state for the menu, saying only what the menu changes, not one for each state it opens from.
- \`move\` names a motion of \`styles/motion.css\`: the new screen runs it over the old one, which runs
  \`<motion>-out\` if there is one. \`motion.move\` and \`motion.ease\` are the tokens; \`"move"\` in \`design.json\` is
  the default.
- \`"by": "itself"\` or \`"by": "typing"\` for what nobody presses, such as an upload finishing. \`"or"\` names other
  outcomes: \`{ "target": "done", "or": { "fails": "failed" } }\`.

### Actors and flows

- An actor is someone the design is viewed as. An interaction gives the usual place; \`instead\` says what this actor
  gets there: \`{ "id": "guest", "name": "Guest", "start": "inbox.one-message", "instead": { "inbox.ready":
  "inbox.one-message" } }\`. \`sees\` lists what else is drawn for them as it is. With two or more, Play has **View as**.
- A flow is the presses of one journey and where it ends: \`{ "id": "read-a-message", "name": "Read a message",
  "start": "inbox", "actor": "member", "steps": ["open-message", "go-back"], "ends": "inbox.ready" }\`. A step with an
  outcome is \`{ "do": "upload-finished", "result": "fails" }\`. \`goal\` says what it is for.
- A flow’s address is \`/projects/PROJECT/design/flows/ID?version=draft\` (\`read_outline\` gives each in full). Give it
  to the person: it opens Play there on what was last saved (without \`version\`, the newest named version). They
  sign in, and must see the project.
- A screen, state or motion that is not there is refused with file and line. Checks reports what cannot be walked: a
  press no interaction answers, an interaction no control uses, and a flow that stops or ends elsewhere. Fix these
  before asking for review. A state no press leads to, such as loading or an error, is normal.
`;
