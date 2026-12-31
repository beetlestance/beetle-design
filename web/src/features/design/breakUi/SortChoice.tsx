/* What a finding is: a bug, expected, or something the product never sends. A bug is a comment
   pinned to what broke, read by people and agents like any other. */
import { onAScreen } from '@beetle-design/contracts';
import { useEffect, useRef, useState } from 'react';
import { fingerprint, type DesignSorted, type DesignSortRequest } from '@beetle-design/contracts';
import { thisBrowser } from '../../../app/browser.js';
import { withRow } from '../listRows.js';
import { personOf } from '../../../app/people.js';
import { Segment } from '../../../components/Segment.js';
import { useDesignReview, useReviewWrites, newDesignCommentId } from '../reviewData.js';
import type { Design, ScreenDef } from '../model.js';
import type { Finding } from '../breaking/findings.js';
import { ANSWERS, commentOf, fieldsOf, saysOf, type Answer } from './sorting.js';

export interface Asked {
  project: string;
  design: Design;
  screen: ScreenDef;
  finding: Finding;
  /** How the page was drawn, kept with a bug's comment. */
  look: { skin: string; viewport: string; profile: string };
}

/** Comments whose finding could not be sorted yet, by finding: asking again adds no second one,
    also after looking at something else. */
const added = new Map<string, string>();
/** The id each finding's comment is sent under, also again after a lost answer. */
const sending = new Map<string, string>();

function useSorts(asked: Asked, onSorted: (entry: DesignSorted, stayed: boolean) => void) {
  const { project, design, screen, finding, look } = asked;
  const writes = useReviewWrites(project);
  const key = [project, design.versionId, screen.id, finding.key].join('|');
  const [comment, setComment] = useState(() => added.get(key));
  const pin = finding.anchors[0];

  const addComment = async (text: string) => {
    if (comment || !pin) return comment;
    const tried = sending.get(key) ?? newDesignCommentId();
    sending.set(key, tried);
    const { id } = await writes.add.mutateAsync({
      id: tried,
      screen: screen.id,
      state: finding.state,
      version: design.versionId,
      element: withRow(
        design,
        { file: pin.file, id: pin.id, fx: 0.5, fy: 0.5 },
        { screen: screen.id, state: finding.state, profile: look.profile },
        finding.row,
      ),
      look: { ...look, browser: thisBrowser },
      text,
    });
    added.set(key, id);
    setComment(id);
    return id;
  };

  const requestOf = (choice: Answer): DesignSortRequest => {
    const limit = choice === 'never' ? finding.limit : undefined;
    return {
      screen: screen.id,
      field: finding.field,
      problem: finding.problem,
      value: finding.value,
      choice,
      schema: fingerprint(finding.schema),
      // Sent also when empty: it says the answer names its fields.
      also: (finding.also ?? []).map((a) => ({ field: a.field, schema: fingerprint(a.schema) })),
      says: saysOf(finding),
      version: design.versionId,
      browser: thisBrowser,
      ...(finding.from ? { size: finding.from.size } : {}),
      ...(limit ? { limit } : {}),
    };
  };

  const sort = async (choice: Answer, text: string) => {
    const request = requestOf(choice);
    const shown = window.location.search;
    try {
      const id = choice === 'bug' ? await addComment(text) : undefined;
      const entry = await writes.sort.mutateAsync({ ...request, ...(id ? { comment: id } : {}) });
      added.delete(key);
      onSorted(entry, window.location.search === shown);
    } catch {
      // The mutation keeps the error, shown below the choice.
    }
  };

  return { sort, pin, isAdded: comment !== undefined, error: writes.error, saving: writes.saving };
}

function hintOf(choice: Exclude<Answer, 'bug'>, { from }: Finding): string {
  if (choice === 'never')
    return `The product never sends this. It is left out${from ? ', and so is everything larger.' : '.'}`;
  return `The page may look like this. It is left out${from ? ' until a smaller value breaks it.' : '.'}`;
}

function Confirm(props: { choice: Exclude<Answer, 'bug'>; finding: Finding; saving: boolean; onSort: () => void }) {
  const { choice, finding, saving, onSort } = props;
  const limit = choice === 'never' ? finding.limit : undefined;
  return (
    <>
      <p className="bk-say">
        {hintOf(choice, finding)}
        {limit && (
          <>
            {' '}
            <b>
              {limit.name} {limit.value}
            </b>{' '}
            on {finding.field} would say so; the schema is not changed here.
          </>
        )}
      </p>
      <button type="button" className="btn" disabled={saving} onClick={onSort}>
        Mark as {ANSWERS[choice].toLowerCase()}
      </button>
    </>
  );
}

function BugText(props: {
  pin: string;
  start: string;
  isAdded: boolean;
  saving: boolean;
  onSort: (text: string) => void;
}) {
  const [text, setText] = useState(props.start);
  const trimmed = text.trim();
  return (
    <form
      className="bk-bug"
      onSubmit={(event) => {
        event.preventDefault();
        if (trimmed && !props.saving) props.onSort(trimmed);
      }}
    >
      <label>
        <span className="sr-only">Comment</span>
        <textarea
          readOnly={props.isAdded}
          rows={8}
          maxLength={4000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <p className="bk-say">
        {props.isAdded
          ? 'The comment is added. The finding is not sorted yet.'
          : `A comment on el:${props.pin}, for people and agents.`}
      </p>
      <button type="submit" className="btn" disabled={!trimmed || props.saving}>
        {props.isAdded ? 'Sort as bug' : 'Add comment'}
      </button>
    </form>
  );
}

function About({ limit }: { limit: Finding['limit'] }) {
  return (
    <p className="bk-say">
      Bug adds a comment here for people and agents.
      {limit && ` Can’t happen needs a limit that says so, such as ${limit.name} ${limit.value}.`}
    </p>
  );
}

const names = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** "Title, Due date and Owner". */
export const allOf = (fields: readonly { name: string }[]) => names.format(fields.map((f) => f.name));

/** The question under a finding, and what each answer does before it is given. */
export function Sort(props: Asked & { onSorted: (entry: DesignSorted, stayed: boolean) => void }) {
  const { finding, design, onSorted } = props;
  const { sort, pin, isAdded, error, saving } = useSorts(props, onSorted);
  const [choice, setChoice] = useState<Answer>();
  const box = useRef<HTMLDivElement>(null);
  // What the answer does may be below the edge of a bottom sheet.
  useEffect(() => {
    if (choice) box.current?.scrollIntoView?.({ block: 'nearest' });
  }, [choice]);
  return (
    <div ref={box} className="bk-sort">
      <p className="bk-ask">What is this?</p>
      <Segment
        label="What is this?"
        tray
        choices={(Object.keys(ANSWERS) as Answer[]).map((key) => ({
          key,
          label: ANSWERS[key],
          title: ANSWERS[key],
          pressed: key === choice,
          onPick: () => setChoice(key === choice ? undefined : key),
        }))}
      />
      {finding.also && <p className="bk-say">Your answer covers {allOf(fieldsOf(finding))}.</p>}
      {!choice && <About limit={finding.limit} />}
      {choice === 'bug' &&
        (pin ? (
          <BugText
            pin={pin.id}
            start={commentOf(design, finding)}
            isAdded={isAdded}
            saving={saving}
            onSort={(text) => void sort('bug', text)}
          />
        ) : (
          <p className="bk-say">Nothing on the page to pin a comment to. Press c to comment on an element.</p>
        ))}
      {choice && choice !== 'bug' && (
        <Confirm choice={choice} finding={finding} saving={saving} onSort={() => void sort(choice, '')} />
      )}
      {error && (
        <p className="cm-check" role="alert">
          {error.message}
        </p>
      )}
    </div>
  );
}

/** For a finding that is sorted already, such as one a link opens. */
export function SortedAs(props: { project: string; entry: DesignSorted; readOnly: boolean; onUndone: () => void }) {
  const { project, entry, readOnly, onUndone } = props;
  const { people, comments = [] } = useDesignReview(project).data ?? {};
  // A bug's comment, by its number on the screen.
  const mine = comments.filter((c) => c.screen === entry.screen && onAScreen(c));
  const comment = mine.find((c) => c.id === entry.comment);
  const { unsort, undo } = useReviewWrites(project);
  return (
    <div className="bk-sort">
      <p className="bk-say">
        Sorted by {personOf(people, entry.by).name}: <b>{ANSWERS[entry.choice]}</b>.
        {comment && ` Comment ${mine.indexOf(comment) + 1}, ${comment.status}.`} {entry.says}
        {entry.browser && ` Seen in ${entry.browser}.`}
      </p>
      {!readOnly && (
        <button
          type="button"
          className="btn ghost"
          disabled={unsort.isPending}
          onClick={() => undo(entry.id, onUndone)}
        >
          Undo
        </button>
      )}
      {unsort.error && <p role="alert">{unsort.error.message}</p>}
    </div>
  );
}
