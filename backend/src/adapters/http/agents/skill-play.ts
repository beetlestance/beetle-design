/* The part of the agents' skill about Play: links, flows and who views them. */
export const prototypeGuide = `## Prototype

A design can be used like the product: in Play a press goes to another screen.

- \`data-go="task-detail"\` on an element goes to that screen; \`data-go="inbox.menu-open"\` to that state of it;
  \`data-go="back"\` to where this play was before (a screen named back is written \`back.<state>\`).
- \`data-move="slide-in"\`, beside \`data-go\`, moves the screens by that motion of \`styles/motion.css\`: the new screen
  runs \`slide-in\` over the old one, which runs \`slide-in-out\` if there is one. Speed and easing are the tokens
  \`motion.move\` (else 240 ms) and \`motion.ease\`. \`"move": "slide-in"\` in \`design.json\` is the default; without
  either the screen just changes.
- In a component write it on the component's element, or take it from the use: \`data-go="prop:to"\` with
  \`<bd-use name="row" to="task-detail">\`. Never on \`bd-use\` or \`bd-slot\`. For rows that go to different places, take
  the target from the row: \`data-attr-data-go="page"\`.
- \`flows.json\` names where to start: \`{ "flows": [{ "id": "open-a-task", "name": "Open a task", "start": "inbox" }] }\`.
  A flow's address is \`/projects/PROJECT/design/flows/ID?version=draft\` (\`read_outline\` gives each in full). Give it to
  the person: it opens Play there on what was last saved (without \`version\`, the newest named version), and on a phone
  shows only the prototype. They sign in, and must see the project.
- A flow may also give \`"goal": "mark the task done"\` and \`"steps": ["inbox", "task-detail", "task-detail.done"]\`: up
  to 30 places in order, the first its start, each led to from the one before by a \`data-go\` or \`data-opens\`. Play then
  shows the goal, how far the person is and **Show me**, which rings the control that leads on. Nothing is blocked.
- Where people see different things (a viewer, an owner), \`flows.json\` may also name up to 10 actors:
  \`"actors": [{ "id": "viewer", "name": "Viewer", "start": "inbox", "places": { "settings": "settings.read-only" } }]\`.
  With two or more, Play has **View as**: a link or a flow's start that leads to a key of \`places\` takes that actor
  to its value. A key equal to its value says the ordinary drawing is this actor's too. A place that is neither the
  actor's start nor a value is captioned "Not drawn for <name>". \`as=<actor id>\` in a flow's address chooses one.
- A screen, state or motion that is not there is refused with file and line. What is typed stays on its screen.
`;
