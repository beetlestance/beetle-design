/* The comment box of a design's Review: pinned to the element pressed on the frame, or one chosen
   from the list; and the choice of a comment to request changes with. */
import { useEffect, useState, type KeyboardEvent } from 'react';
import { anchorKey, type Anchor, type Hit } from '../../../frame/protocol.js';
import { useFocusWhileOpen } from '../review/Composer.js';
import { elementLabel, percent } from './elements.js';
import { isOpen, type Reviewing } from './useReviewing.js';
import type { Design } from './model.js';

function ElementPick({ design, reviewing, elements }: { design: Design; reviewing: Reviewing; elements: Anchor[] }) {
  const { draft, choose } = reviewing.writing;
  const hit = draft?.hit;
  // Before a press or a choice, the screen's first element stands for the screen.
  const first = elements.find((a) => a.file.startsWith('screens/')) ?? elements[0];
  useEffect(() => {
    if (!hit && first) choose(first);
  });
  const current = hit && anchorKey(hit);
  return (
    <label className="dz-el">
      <span>Element</span>
      <select
        value={current ?? ''}
        onChange={(event) => {
          const next = elements.find((a) => anchorKey(a) === event.target.value);
          if (next) choose(next);
        }}
      >
        {hit && !elements.some((a) => anchorKey(a) === current) && (
          <option value={current}>{elementLabel(design, hit)}</option>
        )}
        {elements.map((a) => (
          <option key={anchorKey(a)} value={anchorKey(a)}>
            {elementLabel(design, a)}
          </option>
        ))}
      </select>
    </label>
  );
}

function Problems({ reviewing }: { reviewing: Reviewing }) {
  const { error } = reviewing.writes;
  return (
    <>
      {reviewing.writing.missed && (
        <p className="cm-check" role="alert">
          That spot has no element id. Choose an element from the list.
        </p>
      )}
      {error && (
        <p className="cm-check" role="alert">
          {error.message}
        </p>
      )}
    </>
  );
}

/** The text, and the box's field: focus returns to it after a press on the frame. */
function useText(hit: Hit | undefined) {
  const [text, setText] = useState('');
  const field = useFocusWhileOpen<HTMLTextAreaElement>();
  const pressed = hit && `${anchorKey(hit)} ${hit.fx} ${hit.fy}`;
  useEffect(() => field.current?.focus(), [pressed, field]);
  return { text, setText, field };
}

export function DesignComposer(props: { design: Design; reviewing: Reviewing; elements: Anchor[] }) {
  const { reviewing, elements } = props;
  const { draft } = reviewing.writing;
  const hit = draft?.hit;
  const { text, setText, field } = useText(hit);
  const trimmed = text.trim();
  const ready = Boolean(trimmed && hit && !reviewing.writes.saving);
  const changes = draft?.changes ?? false;
  const send = () => void (ready && reviewing.send(trimmed, changes));
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      reviewing.close();
    } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      send();
    }
  };
  return (
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- Escape and Ctrl+Enter inside the form
    <form
      className="rv-composer dz-composer"
      aria-label="New comment"
      onKeyDown={onKey}
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <div className="composer-head">
        <label htmlFor="design-comment">{changes ? 'Request changes' : 'New comment'}</label>
        {hit && (
          <>
            <span className="dz-elid">el:{hit.id}</span>
            <span className="quiet">
              {percent(hit.fx)} %, {percent(hit.fy)} %
            </span>
          </>
        )}
      </div>
      <ElementPick design={props.design} reviewing={reviewing} elements={elements} />
      <textarea
        id="design-comment"
        ref={field}
        value={text}
        maxLength={4000}
        rows={4}
        placeholder="What should change here?"
        onChange={(event) => setText(event.target.value)}
      />
      <Problems reviewing={reviewing} />
      <p className="composer-hint quiet">Stored with the element id, so it follows the element.</p>
      <div className="composer-foot">
        <button type="button" className="btn ghost" onClick={reviewing.close}>
          Cancel
        </button>
        <button type="submit" className="btn" disabled={!ready}>
          {changes ? 'Comment and request changes' : 'Comment'}
        </button>
      </div>
    </form>
  );
}

/** Request changes with one of the screen's open comments, or write another. */
export function ChangesChoice({ reviewing }: { reviewing: Reviewing }) {
  const box = useFocusWhileOpen<HTMLDivElement>();
  return (
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- Escape closes the dialog
    <div
      ref={box}
      className="rv-composer dz-composer"
      role="dialog"
      aria-label="Request changes"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        reviewing.close();
      }}
    >
      <div className="composer-head">
        <b>Request changes: with which comment?</b>
      </div>
      <ul className="dz-choices">
        {reviewing.mine.map(
          (c, i) =>
            isOpen(c) && (
              <li key={c.id}>
                <button type="button" onClick={() => reviewing.changesWith(c.id)}>
                  <span className="cm-n">{i + 1}</span>
                  <span>{c.text}</span>
                </button>
              </li>
            ),
        )}
      </ul>
      <div className="composer-foot">
        <button type="button" className="btn ghost" onClick={reviewing.close}>
          Cancel
        </button>
        <button type="button" className="btn" onClick={() => reviewing.writing.start(true)}>
          Write a new comment
        </button>
      </div>
    </div>
  );
}
