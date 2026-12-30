/* Every API operation as a command. The method and path come from contracts/operations.json; an entry
   adds the words, the arguments in the path, the query options and the body's schema, whose fields
   become options. An operation only a signed-in browser may use names the page that does it. */
import {
  commentExportRequestSchema,
  designApprovalsRequestSchema,
  designDecisionRequestSchema,
  designDirectionRequestSchema,
  designLockRequestSchema,
  designNameRequestSchema,
  designOperationsRequestSchema,
  designResultsFindRequestSchema,
  designSortRequestSchema,
  reviewFileSchema,
  uploadRequestSchema,
} from '@beetle-design/contracts';
import { commentCommands } from './comment-commands.js';

export interface BodySchema {
  properties?: Readonly<Record<string, unknown>>;
  required?: readonly string[];
}

export interface Command {
  words: string;
  operation: string;
  about: string;
  /** Path parameters given in order after the words; `{project}` is always the project option. */
  args?: readonly string[];
  /** Path parameters and query options used when not given. */
  defaults?: Readonly<Record<string, string>>;
  /** Query options, by their name in the API. */
  query?: readonly string[];
  body?: BodySchema;
  /** The body is a file's bytes, given with --file. */
  bytes?: true;
  /** Sent with --if-match. */
  ifMatch?: true;
  /** The answer is a file: written with --out. */
  file?: string;
}

const version = { version: 'head' };
const latest = { revision: 'latest' };

export const commands: readonly Command[] = [
  { words: 'health', operation: 'health', about: 'Whether the installation answers, and its version' },
  { words: 'sign-in', operation: 'readSignIn', about: 'How people sign in to a network installation' },
  { words: 'skill', operation: 'readAgentSkill', about: 'The agent skill, a .zip', file: 'beetle-design-skill.zip' },
  { words: 'projects', operation: 'listProjects', about: 'The projects you can see' },
  { words: 'organisations', operation: 'listOrganisations', about: 'The organisations you can see, with their ids' },
  { words: 'sides', operation: 'readSides', about: 'Whether a project has a design, an implementation, or both' },
  { words: 'image', operation: 'readBlob', args: ['sha256'], about: 'A screenshot’s bytes', file: 'image.png' },

  { words: 'revisions', operation: 'listRevisions', query: ['cursor', 'limit'], about: 'A project’s revisions' },
  {
    words: 'revision',
    operation: 'openRevision',
    args: ['revision'],
    defaults: latest,
    about: 'One revision: its cases, screenshots and findings',
  },
  {
    words: 'revision preview',
    operation: 'revisionPreview',
    args: ['revision'],
    defaults: latest,
    about: 'A revision’s first screenshot, small, in light and dark',
  },
  {
    words: 'compare',
    operation: 'compareRevisions',
    query: ['before', 'after', 'unchanged'],
    about: 'What changed between two revisions',
  },
  {
    words: 'compare regions',
    operation: 'changedRegions',
    query: ['before', 'after'],
    about: 'Where two images (by SHA-256) differ',
  },
  {
    words: 'review',
    operation: 'readReview',
    args: ['revision'],
    defaults: latest,
    about: 'The review of screenshots: review.json',
  },
  {
    words: 'review write',
    operation: 'writeReview',
    args: ['revision'],
    defaults: latest,
    body: reviewFileSchema,
    ifMatch: true,
    about: 'Replaces review.json',
  },
  {
    words: 'comments',
    operation: 'listCommentExport',
    query: ['revision', 'version', 'direction'],
    about: 'Open comments on screenshots; with --version or --direction, on the design',
  },
  {
    words: 'comments report',
    operation: 'previewCommentExport',
    body: commentExportRequestSchema,
    about: 'A Markdown report of chosen comments',
  },

  { words: 'design', operation: 'readDesign', about: 'A design’s versions, and who is editing it' },
  {
    words: 'design files',
    operation: 'readDesignFiles',
    args: ['version'],
    defaults: version,
    query: ['direction'],
    about: 'Every file of a version, as text',
  },
  {
    words: 'design outline',
    operation: 'readDesignOutline',
    query: ['screen', 'version', 'direction'],
    about: 'A design read small, with each flow’s address; --screen <id> for one screen’s elements, presses and flows',
  },
  {
    words: 'design element',
    operation: 'readDesignElement',
    query: ['file', 'id', 'version', 'direction'],
    about: 'One element’s markup, by id or address',
  },
  {
    words: 'design search',
    operation: 'searchDesign',
    query: ['q', 'version', 'direction'],
    about: 'The lines that hold a text',
  },
  {
    words: 'design changes',
    operation: 'readDesignChanges',
    args: ['version'],
    defaults: version,
    query: ['against', 'direction'],
    about: 'What a version changed',
  },
  {
    words: 'design ways',
    operation: 'readDesignWays',
    args: ['version'],
    defaults: version,
    query: ['direction'],
    about: 'What cannot be walked in a version; under unreached, for information, the states no press leads to',
  },
  {
    words: 'design edit',
    operation: 'editDesign',
    body: designOperationsRequestSchema,
    query: ['direction'],
    about: 'Edits by operations, all or none',
  },
  {
    words: 'design name',
    operation: 'nameDesignVersion',
    body: designNameRequestSchema,
    about: 'Names the head as the next version to review',
  },
  {
    words: 'design lock',
    operation: 'lockDesignScreen',
    args: ['screen'],
    body: designLockRequestSchema,
    query: ['direction'],
    about: 'Takes or renews a screen’s lock',
  },
  {
    words: 'design unlock',
    operation: 'unlockDesignScreen',
    args: ['screen'],
    query: ['agent', 'direction'],
    about: 'Gives up a screen’s lock',
  },
  {
    words: 'design review',
    operation: 'readDesignReview',
    query: ['screen', 'direction', 'cursor', 'limit'],
    defaults: { limit: '50' },
    about: 'Comments and decisions, a page: unresolved comments first; --cursor <next> gives the rest',
  },
  ...commentCommands,
  {
    words: 'design decide',
    operation: 'decideDesignScreen',
    args: ['screen'],
    body: designDecisionRequestSchema,
    about: 'Approves a screen, or with --state one of its states',
  },
  {
    words: 'design undecide',
    operation: 'clearDesignDecision',
    args: ['screen'],
    query: ['state'],
    about: 'Withdraws a decision, or with --state one state’s',
  },
  {
    words: 'design approve',
    operation: 'approveDesignParts',
    body: designApprovalsRequestSchema,
    about:
      'Approves components (--components ["button"]), Stylesheet pages (--pages ["colours"]) and interactions (--interactions ["inbox.open-task.task"]); --alone true settles no state',
  },
  {
    words: 'design unapprove',
    operation: 'clearDesignApprovals',
    query: ['components', 'pages', 'interactions'],
    about: 'Withdraws those approvals: --components button,chip --pages colours --interactions inbox.open-task.task',
  },
  {
    words: 'design sort',
    operation: 'sortDesignBreak',
    body: designSortRequestSchema,
    about: 'Says what a content break is: bug, expected or never',
  },
  { words: 'design unsort', operation: 'unsortDesignBreak', args: ['id'], about: 'Takes that back' },

  {
    words: 'design differs',
    operation: 'getDesignDiffers',
    args: ['version'],
    query: ['against'],
    about: 'Screens made of something else than in another version',
  },
  {
    words: 'design results',
    operation: 'findDesignResults',
    body: designResultsFindRequestSchema,
    about: 'What Checks and Break UI kept, by name',
  },

  { words: 'directions', operation: 'listDirections', about: 'A design’s directions, open and closed' },
  { words: 'direction show', operation: 'readDirection', args: ['direction'], about: 'One direction' },
  {
    words: 'direction start',
    operation: 'startDirection',
    body: designDirectionRequestSchema,
    about: 'Starts an alternative to the design; edit it with --direction <id>',
  },
  {
    words: 'direction close',
    operation: 'closeDirection',
    args: ['direction'],
    about: 'Closes a direction: readable, never edited again',
  },

  {
    words: 'handoff',
    operation: 'readDesignHandoff',
    args: ['version'],
    query: ['screens'],
    about: 'A named version for whoever builds it',
  },
  {
    words: 'handoff file',
    operation: 'readDesignHandoffFile',
    args: ['version'],
    query: ['path', 'screens'],
    about: 'One of its files',
  },
  {
    words: 'handoff download',
    operation: 'downloadDesignHandoff',
    args: ['version'],
    query: ['screens'],
    about: 'All of it, a .zip',
    file: 'handoff.zip',
  },

  { words: 'uploads', operation: 'listActivity', about: 'Uploads not yet published' },
  { words: 'upload status', operation: 'uploadStatus', args: ['upload'], about: 'How far an upload is' },
  {
    words: 'upload start',
    operation: 'createUpload',
    body: uploadRequestSchema,
    about: 'Starts an upload (push does every step)',
  },
  {
    words: 'upload chunk',
    operation: 'sendChunk',
    args: ['upload', 'sha256'],
    query: ['offset'],
    bytes: true,
    about: 'Sends part of a file',
  },
  {
    words: 'upload batch',
    operation: 'sendBatch',
    args: ['upload'],
    bytes: true,
    about: 'Sends several small files, encoded as the API describes',
  },
  { words: 'upload seal', operation: 'sealUpload', args: ['upload'], about: 'Checks and publishes an upload' },
  { words: 'publish', operation: 'publishStagedImport', args: ['id'], about: 'Publishes a dry run kept with --keep' },
];

/** Operations with a command of their own, in place of an entry above. */
export const ownCommands: Readonly<Record<string, string>> = {
  createDesign: 'design create',
  importArchive: 'push',
  readCli: 'update',
  readDesignAppFiles: 'sync',
};

/** Operations the server gives to a signed-in browser only, never to a token: the page that does each. */
export const inBrowser: readonly { words: string; page: string; about: string; operations: readonly string[] }[] = [
  {
    words: 'installation',
    page: '/installation',
    about: 'Settings and the Owner',
    operations: ['readInstallation', 'previewScreenshots', 'keepScreenshots'],
  },
  {
    words: 'members',
    page: '/installation?tab=members',
    about: 'People and their roles',
    operations: ['listMembers', 'changeMember', 'listProjectMembers', 'setProjectMember', 'removeProjectMember'],
  },
  {
    words: 'organisation',
    page: '/',
    about: 'Organisations, their members and moving a project',
    operations: [
      'createOrganisation',
      'renameOrganisation',
      'deleteOrganisation',
      'listOrganisationMembers',
      'lookUpMember',
      'addOrganisationMember',
      'setOrganisationMember',
      'removeOrganisationMember',
      'previewProjectMove',
      'moveProject',
    ],
  },
  {
    words: 'tokens',
    page: '/tokens',
    about: 'Creating and revoking tokens',
    operations: ['listTokens', 'createToken', 'revokeToken'],
  },
  {
    words: 'service-accounts',
    page: '/installation/service-accounts',
    about: 'Machines that sign in',
    operations: [
      'listServiceAccounts',
      'createServiceAccount',
      'listSeenMachines',
      'changeServiceAccount',
      'deleteServiceAccount',
    ],
  },
  {
    words: 'results',
    page: '/',
    about: 'Drawing and checking a design',
    operations: ['readDesignPreview', 'analyseDesign'],
  },
  {
    words: 'watch',
    page: '/',
    about: 'Changes as they happen, in an open page',
    operations: ['watchProject'],
  },
  { words: 'audit', page: '/installation?tab=audit', about: 'The audit list', operations: ['readAudit'] },
  {
    words: 'sessions',
    page: '/installation',
    about: 'Your browsers’ sessions',
    operations: ['startSession', 'readSession', 'endSession', 'listSessions', 'endSessionById', 'endAllSessions'],
  },
  {
    words: 'direction',
    page: '/',
    about: 'Using or removing a direction, which is an Admin’s choice',
    operations: ['useDirection', 'useDirectionPicks', 'removeDirection'],
  },
  {
    words: 'project-settings',
    page: '/',
    about: 'A project’s name and checks',
    operations: ['readProjectSettings', 'changeProjectSettings'],
  },
  {
    words: 'remove',
    page: '/',
    about: 'Removing a project or a refused upload',
    operations: ['removeProject', 'removeUpload'],
  },
];
