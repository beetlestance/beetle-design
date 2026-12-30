/* The agents' tools: each one public operation of contracts/operations.json, so its method and
   path come from there and its permissions from the route table (route-access.ts). Input schemas
   are the operation's request schema plus its path and query parameters. The MCP server and the
   agent skill both read this list. */
import {
  commentExportRequestSchema,
  designApprovalsRequestSchema,
  designCommentEditRequestSchema,
  designCommentRequestSchema,
  designCreateRequestSchema,
  designDecisionRequestSchema,
  designDirectionRequestSchema,
  designFixRequestSchema,
  designLockRequestSchema,
  designNameRequestSchema,
  designOperationsRequestSchema,
  designReopenRequestSchema,
  designReplyEditRequestSchema,
  designReplyRequestSchema,
  operations,
} from '@beetle-design/contracts';
import { allows, type Need, type Standing } from '../../../domain/access.js';
import { bestRole, type TokenPermission } from '../../../domain/tokens.js';
import { screenPattern, versionPattern } from '../design-http.js';
import { namedVersionPattern } from '../handoff-routes.js';
import { directionPattern, projectPathPattern } from '../params.js';
import { declarationOf } from '../route-access.js';

export interface Parameter {
  schema: { type: 'string'; description: string; pattern?: string; maxLength?: number };
  /** Required unless it has a default or is optional. */
  optional?: boolean;
  default?: string;
  /** What a path parameter must match before it is put in the path. */
  pattern?: RegExp;
}

interface RequestSchema {
  properties: Readonly<Record<string, unknown>>;
  required?: readonly string[];
}

export interface AgentTool {
  name: string;
  description: string;
  /** The operation's name in operations.json. */
  operation: string;
  body?: RequestSchema;
  query?: Readonly<Record<string, Parameter>>;
  /** Path parameters that differ from `pathParameters` for this tool. */
  path?: Readonly<Record<string, Parameter>>;
  /** Another operation, called instead when this argument is given: in the body of a POST, or in the
      query of a GET beside the tool's own. */
  alternative?: { argument: string; operation: string } & ({ body: RequestSchema } | { parameter: Parameter });
}

const text = (description: string, more: Partial<Parameter['schema']> = {}) => ({
  type: 'string' as const,
  description,
  ...more,
});

const path = (description: string, pattern: RegExp, fallback?: string): Parameter => ({
  schema: text(description, { pattern: pattern.source }),
  pattern,
  ...(fallback === undefined ? {} : { default: fallback }),
});

const pathParameters: Readonly<Record<string, Parameter>> = {
  project: path('A project id, as list_projects gives it.', projectPathPattern),
  screen: path('A screen id.', screenPattern),
  id: path('A comment id, as read_review gives it.', /^c[0-9a-f]{12}$/),
  version: path('A version id, or head.', versionPattern, 'head'),
  direction: path('A direction id, as list_directions gives it.', directionPattern),
};

/** A tool's path parameter: its own, else the usual one. */
export const pathParameter = (tool: AgentTool, name: string): Parameter =>
  (tool.path?.[name] ?? pathParameters[name]) as Parameter;

const version: Parameter = { schema: text('A version id, or head (the default).'), optional: true };

/** On the tools that work on a direction as well as on the design. */
const direction: Parameter = {
  schema: text('A direction id: work on that direction, not on the design. Leave out for the design.', {
    pattern: directionPattern.source,
  }),
  pattern: directionPattern,
  optional: true,
};

const reads: AgentTool[] = [
  { name: 'list_projects', operation: 'listProjects', description: 'The projects you can see, each with its kind.' },
  {
    name: 'list_organisations',
    operation: 'listOrganisations',
    description: 'The organisations you can see; a new project goes into one of them.',
  },
  { name: 'read_design', operation: 'readDesign', description: 'A design’s versions and who is editing it.' },
  {
    name: 'read_outline',
    operation: 'readDesignOutline',
    description:
      'A design read small. Without screen: each screen’s state ids; components, patterns and layouts by name, file and root element id; unsampled, the components and patterns without a sample; classes, tokens, motion names, content keys, the design’s own interactions, the flows with their addresses and the actors. With screen, that screen alone: the files that write it and their elements by id (with a use’s component and data, and what it says was pressed), its own components among them, its interactions, the flows that start or end on it, with their steps, and what each actor sees or is taken to there. read_element answers a component’s markup from its file and id. An element a component draws is addressed by its use’s id and its own (m1/title); comments, findings and states name it so. unheld counts the rules of styles/ that style what a component or a list’s rows hold.',
    query: {
      screen: { schema: text('A screen id: that screen’s details instead of the whole design.'), optional: true },
      version,
      direction,
    },
  },
  {
    name: 'read_element',
    operation: 'readDesignElement',
    description: 'One element’s markup with its children.',
    query: {
      file: {
        schema: text(
          'A markup path, such as screens/inbox/index.html, screens/inbox/views/list.html or components/menu.html.',
        ),
      },
      id: {
        schema: text(
          'The element’s data-id, or the address of one a component draws, such as m1/title: the answer says where it is written.',
        ),
      },
      version,
      direction,
    },
  },
  {
    name: 'search_design',
    operation: 'searchDesign',
    description: 'The lines of a design that contain a text.',
    query: { q: { schema: text('The text, case ignored.', { maxLength: 200 }) }, version, direction },
  },
  {
    name: 'read_changes',
    operation: 'readDesignChanges',
    description:
      'What a version changed, by file and element, and under flows the paths that now go another way. For a direction, against its from.id answers everything it changes.',
    query: {
      against: { schema: text('The version to compare with (default the one before).'), optional: true },
      direction,
    },
  },
  {
    name: 'read_handoff',
    operation: 'readDesignHandoff',
    description:
      'A named version for whoever builds it. Without path, handoff.json: the screens with their approval, states and upload ids, known limits, notes for the builder, comments not resolved, and the files. With path, that file’s text: start with README.md. preview.html is every screen live, for a browser, and large: save it to a file instead of reading it. Only approved screens, unless screens is all.',
    path: { version: path('A named version, such as v3, or its id.', namedVersionPattern) },
    query: {
      screens: { schema: text('approved (the default), or all: those not approved too, marked.'), optional: true },
    },
    alternative: {
      argument: 'path',
      operation: 'readDesignHandoffFile',
      parameter: { schema: text('One of the files handoff.json lists, such as README.md.', { maxLength: 120 }) },
    },
  },
  {
    name: 'read_review',
    operation: 'readDesignReview',
    description:
      'A design’s comments, each with its history (fixes, reopenings, replies, resolved), and decisions; statuses, each screen’s (approved, changes, fixed or undecided), and stateStatuses, each state’s; gone, the comments whose screen or element is not in the head version; and under sorted what people said of content that broke a screen: a bug (see its comment’s status), expected, or never (the product cannot send it; a limit, when there is one, would rule it out). browser is where a person saw it. move, on a comment made while playing, says it is about that move: from a screen and state, to another, by a motion of styles/motion.css. A comment with component is on that component (variant: which kind), not on a screen: fix it in components/<component>.html. A comment with style is on the Stylesheet (its page and, when named, a token or motion): change that in tokens.json or styles/motion.css, not in a screen. It answers one page: comments not resolved first, then resolved ones, then decisions; total counts both lists, and next, unless null, is the cursor for the rest. Once a page holds a resolved comment or a decision, you have every unresolved comment. statuses and stateStatuses are always of the whole review.',
    query: {
      screen: { schema: text('Only this screen’s.'), optional: true },
      cursor: { schema: text('The next of the page before, for the one after it.'), optional: true },
      limit: { schema: text('How many comments and decisions, 1 to 200 (default 50).'), default: '50' },
      direction,
    },
  },
  {
    name: 'read_comments_report',
    operation: 'listCommentExport',
    description:
      'Review comments to fix, of a project’s screenshots or of its design, never both at once. Without version or direction: the screenshots’. With version (head or a version id) or direction: the design’s, or that direction’s. Without comments: the open and reopened ones. With their ids: a Markdown report of them.',
    query: {
      revision: { schema: text('Screenshots: a revision id, or latest (the default).'), optional: true },
      version: { schema: text('Design: a version id, or head, instead of revision.'), optional: true },
      direction,
    },
    alternative: { argument: 'comments', operation: 'previewCommentExport', body: commentExportRequestSchema },
  },
];

const directionReads: AgentTool[] = [
  {
    name: 'list_directions',
    operation: 'listDirections',
    description:
      'A design’s directions, open and closed: named alternatives to it, each with its sentence, state, head, the screens it changes and its comment counts.',
  },
  { name: 'read_direction', operation: 'readDirection', description: 'One direction of a design.' },
];

const directionEdits: AgentTool[] = [
  {
    name: 'start_direction',
    operation: 'startDirection',
    description:
      'Starts a direction from the design as it is now: an alternative to show beside it, such as one of three ideas for a screen. Name it and say in one sentence what is different and why. Then read_outline and edit_design with its id; the design itself stays as it is. At most 4 are open.',
    body: designDirectionRequestSchema,
  },
  {
    name: 'close_direction',
    operation: 'closeDirection',
    description:
      'Closes a direction: it can still be read, never edited or reopened. Only when the user asks, or to discard one you started by mistake.',
  },
];

const edits: AgentTool[] = [
  {
    name: 'create_design',
    operation: 'createDesign',
    description:
      'Creates a design from its files as version v1: in a new project (Owner or Admin), or in a screenshot project that has no design. A request is at most 1 MiB: start small and add to it with edit_design. A design needs no screen: begin with tokens and components, each component with a sample in its file (<template data-sample>, <script type="application/json" data-sample>), and never make a screen only to show components. Use the folder layout: screens/<id>/index.html, views/, dialogs/, data/, states.json (a record per state) and interactions.json; locales/en/<id>.json, layouts/<name>.html, components/<name>.html, patterns/<name>.html, assets/. One part or component a file.',
    body: designCreateRequestSchema,
  },
  {
    name: 'edit_design',
    operation: 'editDesign',
    description:
      'Edits a design, or with direction one of its directions, by operations, all or none, as one checkpoint after base (the head from read_outline of the same one). screens/<id>.html and components/<name>.html name the element’s file in a folder layout too, a pattern or a screen’s own component included. renamePress renames a press in markup, content, interactions and flows together. Refusals name each problem.',
    body: designOperationsRequestSchema,
    query: { direction },
  },
  {
    name: 'name_version',
    operation: 'nameDesignVersion',
    description: 'Names the head checkpoint as the next version, which reviewers decide on.',
    body: designNameRequestSchema,
  },
  {
    name: 'lock_screen',
    operation: 'lockDesignScreen',
    description: 'Takes or renews a screen’s lock while you edit it; it lasts 45 seconds.',
    body: designLockRequestSchema,
    query: { direction },
  },
  {
    name: 'unlock_screen',
    operation: 'unlockDesignScreen',
    description: 'Gives up a screen’s lock.',
    query: { agent: { schema: text('The agent name the lock was taken with.'), optional: true }, direction },
  },
];

const judging: AgentTool[] = [
  {
    name: 'add_comment',
    operation: 'addDesignComment',
    description:
      'Comments on an element of a screen state. move, when the comment is about how one screen or state becomes another, names both ends and the motion. With component, comments on that component: element.file is components/<component>.html, screen and state name one that draws it, and it takes no move. A list’s rows share one address: element.row ({number from 1, text?: the start of the row’s own text}) says which one is meant. With style ({page, name?}), comments on the Stylesheet page and, with name, on that token or motion: element is {file: tokens.json or styles/motion.css, id: style, fx: 0, fy: 0}, and it takes no component and no move.',
    body: designCommentRequestSchema,
    query: { direction },
  },
  {
    name: 'mark_fixed',
    operation: 'fixDesignComment',
    description:
      'Marks an open or reopened comment fixed: what changed and the version that has the fix. When what it was about moved, such as to another screen, give place: the screen, state and element of that version where the answer is now.',
    body: designFixRequestSchema,
    query: { direction },
  },
  {
    name: 'resolve_comment',
    operation: 'resolveDesignComment',
    description: 'Resolves a fixed comment, or your own open one.',
    query: { direction },
  },
  {
    name: 'reopen_comment',
    operation: 'reopenDesignComment',
    description: 'Reopens a fixed comment. text says what is still wrong.',
    body: designReopenRequestSchema,
    query: { direction },
  },
  {
    name: 'reply_comment',
    operation: 'replyDesignComment',
    description:
      'Replies to a comment that is not resolved; its status stays. While your reply is the last thing on it, the person is told you ask and wait for their answer.',
    body: designReplyRequestSchema,
    query: { direction },
  },
  {
    name: 'edit_reply',
    operation: 'editDesignReply',
    description:
      'Rewrites a reply you wrote, or what you said was still wrong, while the comment is not resolved. kind and at are those of the step in the comment’s history.',
    body: designReplyEditRequestSchema,
    query: { direction },
  },
  {
    name: 'edit_comment',
    operation: 'editDesignComment',
    description: 'Rewrites a comment you wrote, while it is open or reopened.',
    body: designCommentEditRequestSchema,
    query: { direction },
  },
  {
    name: 'delete_comment',
    operation: 'deleteDesignComment',
    description: 'Deletes a comment you wrote, while it is open or reopened.',
    query: { direction },
  },
  {
    name: 'decide',
    operation: 'decideDesignScreen',
    description:
      'Approves a screen at a named version: with state one of its states, else every state. There is no request for changes: add_comment says what to change.',
    body: designDecisionRequestSchema,
  },
  {
    name: 'clear_decision',
    operation: 'clearDesignDecision',
    description: 'Clears a screen’s decision: with state one state’s, else every state’s.',
    query: { state: { schema: text('Only this state’s.'), optional: true } },
  },
  {
    name: 'approve_parts',
    operation: 'approveDesignParts',
    description:
      'Approves components, Stylesheet pages and interactions (screen.press.to: a screen, a press on it and the screen it takes to, or back) at a named version, all named or none. A state that changed only by them, all of them approved, keeps its approval. With alone true it settles no state: each then needs its own. A state never approved stays so. states approves these states in the same action.',
    body: designApprovalsRequestSchema,
  },
  {
    name: 'clear_part_approvals',
    operation: 'clearDesignApprovals',
    description:
      'Withdraws the approvals of components, Stylesheet pages and interactions: the states that components and pages settled ask for approval again.',
    query: {
      components: { schema: text('Component names, with commas between.'), optional: true },
      pages: { schema: text('Stylesheet pages, with commas between.'), optional: true },
      interactions: { schema: text('Interactions, screen.press.to, with commas between.'), optional: true },
    },
  },
];

export const agentTools: readonly AgentTool[] = [...reads, ...directionReads, ...edits, ...directionEdits, ...judging];

export interface Route {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** As operations.json writes it, with the base path and without the query: `…/{project}/…`. */
  path: string;
}

/** An operation's method and path; an unknown name is a programming error. */
export function routeOf(name: string): Route {
  const found = operations.operations.find((operation) => operation.name === name);
  if (!found) throw new Error(`operations.json has no ${name}`);
  return { method: found.method as Route['method'], path: `${operations.basePath}${found.path.split('?')[0]}` };
}

export const pathNames = (route: Route): string[] => [...route.path.matchAll(/\{(\w+)\}/g)].map((m) => m[1] as string);

/** What the route table asks for an operation. */
export function accessOf(name: string) {
  const { method, path: template } = routeOf(name);
  const declaration = declarationOf(method, template.replace(/\{(\w+)\}/g, ':$1'));
  if (!declaration?.token) throw new Error(`${name} admits no token`);
  return { ...declaration, token: declaration.token };
}

/** Whether these token permissions and this person's (or service account's) roles reach the tool
    on some project. The call itself is checked again on the project it names. */
export function usable(tool: AgentTool, permissions: readonly TokenPermission[], standing: Standing): boolean {
  const { token, scope, permission } = accessOf(tool.operation);
  if (!permissions.includes(token)) return false;
  return scope !== 'project' || allows(bestRole(standing), permission as Need);
}

/** The tool's input as JSON Schema. */
export function inputSchema(tool: AgentTool) {
  const properties: Record<string, object> = {};
  const required: string[] = [];
  const parameters = [
    ...pathNames(routeOf(tool.operation)).map((name) => [name, pathParameter(tool, name)] as const),
    ...Object.entries(tool.query ?? {}),
  ];
  for (const [name, parameter] of parameters) {
    properties[name] = parameter.schema;
    if (!parameter.optional && parameter.default === undefined) required.push(name);
  }
  if (tool.body) {
    Object.assign(properties, tool.body.properties);
    required.push(...(tool.body.required ?? []));
  }
  if (tool.alternative) {
    const { argument } = tool.alternative;
    properties[argument] =
      'body' in tool.alternative
        ? (tool.alternative.body.properties[argument] as object)
        : tool.alternative.parameter.schema;
  }
  return { type: 'object' as const, properties, required, additionalProperties: false };
}
