/* The comment box of a design's Review: pinned to the element pressed on the frame, or one chosen
   from the list. */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { anchorKey, type Anchor, type Hit } from '../../../frame/protocol.js';
import { Icon } from '../../components/Icon.js';
import { MenuButton } from '../../components/Menu.js';
import { useFocusWhileOpen } from '../review/Composer.js';
import { useBesideChosen } from '../review/useBesideChosen.js';
import { tagOf } from './elements.js';
import type { Reviewing } from './useReviewing.js';
import { titleOf, type Design } from './model.js';
import { partName } from './partName.js';
import { MoveLine } from './MoveLine.js';

/** What the comment is on: the element's name, its id beside it in grey, and the others in a menu. */
function ElementPick({ design, reviewing, elements }: { design: Design; reviewing: Reviewing; elements: Anchor[] }) {
  const { draft, choose } = reviewing.writing;
  const hit = draft?.hit;
  // Before a press or a choice, the screen's first element stands for the screen.
  const first = elements.find((a) => a.file.startsWith('screens/')) ?? elements[0];
  useEffect(() => {
    if (!hit && first) choose(first);
  });
  if (!hit) return null;
  // A sheet's components have names of parts in common, so each is said with its own.
  const several = new Set(elements.map((a) => a.file)).size > 1;
  const nameOf = (anchor: Anchor) => {
    const part = partName(design, anchor) ?? tagOf(design, anchor) ?? 'Element';
    const component = several ? /^components\/(.+)\.html$/.exec(anchor.file)?.[1] : undefined;
    return component ? `${titleOf(component)}: ${part}` : part;
  };
  const current = anchorKey(hit);
  const listed = elements.some((a) => anchorKey(a) === current) ? elements : [hit, ...elements];
  const entries = listed.map((a) => ({
    id: anchorKey(a),
    name: nameOf(a),
    status: `el:${a.id}`,
    checked: anchorKey(a) === current,
    // The one already chosen keeps the point that was pressed.
    onPick: () => anchorKey(a) !== current && choose(a),
  }));
  return (
    <MenuButton
      className="dz-on"
      aria-label={`Element: ${nameOf(hit)}, el:${hit.id}`}
      menu={{ heading: '', label: 'Element', entries, place: 'below' }}
    >
      <span className="dz-on-name">{nameOf(hit)}</span>
      <span className="dz-on-id">el:{hit.id}</span>
      <Icon name="down" />
    </MenuButton>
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
  const form = useRef<HTMLFormElement>(null);
  const style = useBesideChosen(form, hit !== undefined);
  const trimmed = text.trim();
  const ready = Boolean(trimmed && hit && !reviewing.writes.saving);
  const send = () => void (ready && reviewing.send(trimmed));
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
      ref={form}
      style={style}
      className="rv-composer dz-composer"
      aria-label="New comment"
      onKeyDown={onKey}
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <h2>New comment</h2>
      <Problems reviewing={reviewing} />
      {draft?.move && <MoveLine design={props.design} move={draft.move} play={reviewing.play} />}
      <ElementPick design={props.design} reviewing={reviewing} elements={elements} />
      <label htmlFor="design-comment">What should change here?</label>
      <textarea
        id="design-comment"
        ref={field}
        value={text}
        maxLength={4000}
        rows={4}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="composer-foot">
        <button type="button" className="btn ghost" onClick={reviewing.close}>
          Cancel
        </button>
        <button type="submit" className="btn" disabled={!ready}>
          Comment
        </button>
      </div>
    </form>
  );
}
