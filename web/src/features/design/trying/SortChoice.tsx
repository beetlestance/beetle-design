/* What a break is: a bug, expected, or something the product never sends. A bug is a comment pinned
   to what broke, read by people and agents like any other. */
import { useEffect, useRef, useState } from 'react';
import type { DesignSorted, DesignSortRequest } from '@beetle-design/contracts';
import { personOf } from '../../../app/people.js';
import { Segment } from '../../../components/Segment.js';
import { useDesignReview, useReviewWrites } from '../reviewData.js';
import type { Design, ScreenDef } from '../model.js';
import type { Stage } from './breaks.js';
import { profileOf } from './engine.js';
import { ANSWERS, commentOf, fingerprint, limitFor, saysOf, type Answer } from './sorting.js';

interface Asked {
  project: string;
  design: Design;
  screen: ScreenDef;
  skin: string;
  stage: Stage;
}

const HINT: Record<Exclude<Answer, 'bug'>, string> = {
  expected: 'The page may look like this. It is left out until a smaller value breaks it.',
  never: 'The product never sends this. It is left out, and so is everything larger.',
};

function useSorts({ project, design, screen, skin, stage }: Asked, onSorted: (entry: DesignSorted) => void) {
  const writes = useReviewWrites(project);
  // Kept when only the second write failed, so trying again adds no second comment.
  const [comment, setComment] = useState<string>();
  const pin = stage.broken[0] ?? stage.changed;

  const addComment = async (text: string) => {
    if (comment || !pin) return comment;
    const { id } = await writes.add.mutateAsync({
      screen: screen.id,
      state: stage.field.state.id,
      version: design.versionId,
      element: { file: pin.file, id: pin.id, fx: 0.5, fy: 0.5 },
      look: { skin, viewport: stage.viewport.id, profile: profileOf(screen) },
      text,
    });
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
      ...(stage.size === undefined ? {} : { size: stage.size }),
      ...(limit ? { limit } : {}),
    };
    try {
      const id = choice === 'bug' ? await addComment(text) : undefined;
      onSorted(await writes.sort.mutateAsync({ ...request, ...(id ? { comment: id } : {}) }));
    } catch {
      // The mutation keeps the error, shown below the choice.
    }
  };

  return { sort, pin, error: writes.error, saving: writes.saving };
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
        {HINT[choice]}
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

function BugText(props: { pin: string; start: string; saving: boolean; onSort: (text: string) => void }) {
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
        <textarea rows={7} maxLength={4000} value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <p className="dz-sortnote">A comment on el:{props.pin}, for people and agents.</p>
      <button type="submit" className="btn" disabled={!trimmed || props.saving}>
        Add comment
      </button>
    </form>
  );
}

/** The question under a break, and what each answer does before it is given. */
export function Sort(props: Asked & { value: string; onSorted: (entry: DesignSorted) => void }) {
  const { stage, value, onSorted } = props;
  const { sort, pin, error, saving } = useSorts(props, onSorted);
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
export function SortedAs({ project, entry, readOnly }: { project: string; entry: DesignSorted; readOnly: boolean }) {
  const { people } = useDesignReview(project).data ?? {};
  const { unsort } = useReviewWrites(project);
  return (
    <div className="empty-note dz-sortedas">
      <p>
        Sorted by {personOf(people, entry.by).name}: <b>{ANSWERS[entry.choice]}</b>. {entry.says}
      </p>
      {!readOnly && (
        <button type="button" className="btn ghost" disabled={unsort.isPending} onClick={() => unsort.mutate(entry.id)}>
          Undo
        </button>
      )}
      {unsort.error && <p role="alert">{unsort.error.message}</p>}
    </div>
  );
}
