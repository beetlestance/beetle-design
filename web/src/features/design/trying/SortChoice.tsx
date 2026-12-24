/* What a break is: a bug, expected, or something the product never sends. A bug is a comment pinned
   to what broke, read by people and agents like any other. */
import { useEffect, useRef, useState } from 'react';
import type { DesignSorted, DesignSortRequest } from '@beetle-design/contracts';
import { thisBrowser } from '../../../app/browser.js';
import { personOf } from '../../../app/people.js';
import { Segment } from '../../../components/Segment.js';
import { useDesignReview, useReviewWrites } from '../reviewData.js';
import type { Design, ScreenDef } from '../model.js';
import type { Stage } from './breaks.js';
import { profileOf } from './engine.js';
import { fingerprint } from '@beetle-design/contracts';
import { ANSWERS, commentOf, limitFor, saysOf, type Answer } from './sorting.js';

interface Asked {
  project: string;
  design: Design;
  screen: ScreenDef;
  skin: string;
  stage: Stage;
}

function hintOf(choice: Exclude<Answer, 'bug'>, { size }: Stage): string {
  if (choice === 'never')
    return `The product never sends this. It is left out${size === undefined ? '.' : ', and so is everything larger.'}`;
  return `The page may look like this. It is left out${size === undefined ? '.' : ' until a smaller value breaks it.'}`;
}

/** Comments whose break could not be sorted yet, by break: trying again adds no second one, also
    after looking at something else. */
const added = new Map<string, string>();

function useSorts(
  { project, design, screen, skin, stage }: Asked,
  onSorted: (entry: DesignSorted, stayed: boolean) => void,
) {
  const writes = useReviewWrites(project);
  const key = [project, design.versionId, screen.id, stage.field.name, stage.key].join('|');
  const [comment, setComment] = useState(() => added.get(key));
  const pin = stage.broken[0] ?? stage.changed;

  const addComment = async (text: string) => {
    if (comment || !pin) return comment;
    const { id } = await writes.add.mutateAsync({
      screen: screen.id,
      state: stage.field.state.id,
      version: design.versionId,
      element: { file: pin.file, id: pin.id, fx: 0.5, fy: 0.5 },
      look: { skin, viewport: stage.viewport.id, profile: profileOf(screen), browser: thisBrowser },
      text,
    });
    added.set(key, id);
    setComment(id);
    return id;
  };

  const sort = async (choice: Answer, text: string) => {
    const limit = choice === 'never' ? limitFor(stage) : undefined;
    const request: DesignSortRequest = {
      screen: screen.id,
      field: stage.field.name,
      problem: stage.key,
      value: stage.value.id,
      choice,
      schema: fingerprint(stage.field.schema),
      says: saysOf(stage),
      version: design.versionId,
      browser: thisBrowser,
      ...(stage.size === undefined ? {} : { size: stage.size }),
      ...(limit ? { limit } : {}),
    };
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

function Confirm({
  choice,
  stage,
  saving,
  onSort,
}: {
  choice: Exclude<Answer, 'bug'>;
  stage: Stage;
  saving: boolean;
  onSort: () => void;
}) {
  const limit = choice === 'never' ? limitFor(stage) : undefined;
  return (
    <>
      <p className="dz-sortnote">
        {hintOf(choice, stage)}
        {limit && (
          <>
            {' '}
            <b>
              {limit.name} {limit.value}
            </b>{' '}
            on {stage.field.name} would say so; the schema is not changed here.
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
      className="dz-sortform"
      onSubmit={(event) => {
        event.preventDefault();
        if (trimmed && !props.saving) props.onSort(trimmed);
      }}
    >
      <label>
        <span className="sr-only">Comment</span>
        <textarea
          readOnly={props.isAdded}
          rows={7}
          maxLength={4000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <p className="dz-sortnote">
        {props.isAdded
          ? 'The comment is added. The break is not sorted yet.'
          : `A comment on el:${props.pin}, for people and agents.`}
      </p>
      <button type="submit" className="btn" disabled={!trimmed || props.saving}>
        {props.isAdded ? 'Sort as bug' : 'Add comment'}
      </button>
    </form>
  );
}

/** The question under a break, and what each answer does before it is given. */
export function Sort(props: Asked & { value: string; onSorted: (entry: DesignSorted, stayed: boolean) => void }) {
  const { stage, value, onSorted } = props;
  const { sort, pin, isAdded, error, saving } = useSorts(props, onSorted);
  const [choice, setChoice] = useState<Answer>();
  const box = useRef<HTMLDivElement>(null);
  // What the answer does may be below the edge of a bottom sheet.
  useEffect(() => {
    if (choice) box.current?.scrollIntoView?.({ block: 'nearest' });
  }, [choice]);
  return (
    <div ref={box} className="dz-sort">
      <p className="dz-sortask">What is this?</p>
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
      {choice === 'bug' &&
        (pin ? (
          <BugText
            pin={pin.id}
            start={commentOf(stage, value)}
            isAdded={isAdded}
            saving={saving}
            onSort={(text) => void sort('bug', text)}
          />
        ) : (
          <p className="dz-sortnote">Nothing on the page to pin a comment to. Press c to comment on an element.</p>
        ))}
      {choice && choice !== 'bug' && (
        <Confirm choice={choice} stage={stage} saving={saving} onSort={() => void sort(choice, '')} />
      )}
      {error && (
        <p className="cm-check" role="alert">
          {error.message}
        </p>
      )}
    </div>
  );
}

/** For a value that is sorted already, such as one a link opens. */
export function SortedAs(props: { project: string; entry: DesignSorted; readOnly: boolean; onUndone: () => void }) {
  const { project, entry, readOnly, onUndone } = props;
  const { people } = useDesignReview(project).data ?? {};
  const { unsort, undo } = useReviewWrites(project);
  return (
    <div className="empty-note dz-sortedas">
      <p>
        Sorted by {personOf(people, entry.by).name}: <b>{ANSWERS[entry.choice]}</b>. {entry.says}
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
