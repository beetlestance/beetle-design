/* How a handoff's screens are said, in the dialog and beside a decision. */
import type { Handoff, HandoffScreen } from './data.js';

const most = 3;

/** "tokens.json, screens/inbox.html and 4 more". */
export function someOf(names: readonly string[]): string {
  const more = names.length - most;
  return more > 0 ? `${names.slice(0, most).join(', ')} and ${more} more` : names.join(', ');
}

export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** `open`: the screen's comments that ask for a change, as far as the handoff lists them. */
type Said = (screen: HandoffScreen, version: string, open: number) => string;

export const STATUS: Record<HandoffScreen['status'], { tone: string; badge: string; why: Said }> = {
  approved: {
    tone: 'is-ok',
    badge: 'Approved',
    why: ({ at }, version) =>
      at === version ? `Approved at ${at}` : `Approved at ${at}; nothing it uses has changed since.`,
  },
  changed: {
    tone: '',
    badge: 'Changed since approval',
    why: ({ at }) => `Approved at ${at}`,
  },
  later: {
    tone: '',
    badge: 'Not decided',
    why: ({ at }) => `Approved at ${at}, which replaced any earlier approval.`,
  },
  changes: {
    tone: 'is-fail',
    badge: 'Changes requested',
    why: (_screen, _version, open) => (open > 0 ? plural(open, 'open comment') : 'A comment asks for a change.'),
  },
  fixed: { tone: 'is-warn', badge: 'Fixed, check it', why: () => 'Comments are marked fixed and not yet checked.' },
  undecided: { tone: '', badge: 'Not decided', why: () => 'Not every state is approved.' },
};

export interface Line {
  tone: string;
  text: string;
}

type NoteId = NonNullable<Handoff['notes']>[number]['id'];

const FORMATS: Partial<Record<NoteId, string>> = { numbers: 'number', money: 'money', dates: 'date' };
const TOPICS: [NoteId, string][] = [
  ['initials', 'initials'],
  ['missing', 'missing values'],
  ['one', '“1 member”'],
];

/** The builder's notes on these screens in a line; README.md says each in full. With no screen chosen,
    those of every screen. Empty when there is none. */
export function notesLine(handoff: Handoff, screens: readonly HandoffScreen[]): string {
  const ids = new Set(screens.map((s) => s.id));
  const on = (handoff.notes ?? []).filter((n) => ids.size === 0 || n.screens.some((s) => ids.has(s)));
  const has = new Set(on.map((n) => n.id));
  const formats = Object.entries(FORMATS).flatMap(([id, word]) => (has.has(id as NoteId) ? [word] : []));
  const last = formats.pop();
  const said = [
    ...TOPICS.flatMap(([id, words]) => (has.has(id) ? [words] : [])),
    ...formats,
    ...(last === undefined ? [] : [`${last} formats`]),
  ];
  if (said.length === 0) return '';
  const end = said.pop() as string;
  const line = said.length > 0 ? `${said.join(', ')} and ${end}` : end;
  return `${line.charAt(0).toUpperCase()}${line.slice(1)}.`;
}

const shownBroken = 4;

/** What is still open on the screens that would be handed off. */
export function openOn(handoff: Handoff, screens: readonly HandoffScreen[]): Line[] {
  const ids = new Set(screens.map((s) => s.id));
  // A comment on a component or on the styles may name no screen.
  const comments = handoff.comments.filter((c) => c.screen === undefined || ids.has(c.screen)).length;
  const limits = handoff.knownLimits.filter((l) => ids.has(l.screen));
  const bugs = limits.filter((l) => l.choice === 'bug').length;
  const others = limits.length - bugs;
  const broken = screens.flatMap((s) =>
    s.states.flatMap((x) => (x.doesNotLoad === undefined ? [] : [`${s.title}, ${x.id.replaceAll('-', ' ')}`])),
  );
  const lines: Line[] = [];
  if (comments > 0) {
    const count = handoff.moreComments > 0 ? `More than ${comments} comments` : plural(comments, 'comment');
    lines.push({ tone: 'is-warn', text: `${count} not resolved. The handoff carries the text, without names.` });
  }
  if (bugs > 0) {
    const rest = others > 0 ? `, and ${plural(others, 'other known limit')}` : '';
    lines.push({ tone: 'is-fail', text: `${plural(bugs, 'content bug')} still open${rest}.` });
  } else if (others > 0) lines.push({ tone: '', text: `${plural(others, 'known limit')} of the content.` });
  for (const state of broken.slice(0, shownBroken)) lines.push({ tone: 'is-fail', text: `${state}, does not load.` });
  if (broken.length > shownBroken)
    lines.push({ tone: 'is-fail', text: `${plural(broken.length - shownBroken, 'more state')} do not load.` });
  return lines;
}

/** What an agent is told, with the installation's MCP server connected. */
export const promptOf = ({ project, version }: Handoff, all: boolean) =>
  `Read the handoff of design “${project.id}” at ${version.name} with the Beetle Design tool read_handoff` +
  `${all ? ' (screens: all)' : ''}, starting with README.md, and build it here.`;
