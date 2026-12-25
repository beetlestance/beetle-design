/* The side panel's content choice: the design's own, then Break UI's sets. No other place chooses
   content. */
import { Icon } from '../../../components/Icon.js';
import { usePopup } from '../../../components/usePopup.js';
import { useQueryChange, type Change } from '../view.js';
import { CONTENT_SETS, setIn } from './link.js';

function Row(props: { label: string; says?: string; checked: boolean; onPick: () => void }) {
  return (
    <button type="button" role="menuitemradio" aria-checked={props.checked} onClick={props.onPick}>
      <b>{props.label}</b>
      {props.says && <span>{props.says}</span>}
    </button>
  );
}

export function ContentSelect(props: { profiles: readonly { id: string; label: string }[]; profile: string }) {
  const { profiles, profile } = props;
  const [params, change] = useQueryChange();
  const popup = usePopup();
  const set = setIn(params);
  const chosen = CONTENT_SETS.find((s) => s.id === set)?.label ?? profiles.find((p) => p.id === profile)?.label;
  const pick = (next: Change) => {
    change({ ...next, break: undefined });
    popup.close();
  };
  return (
    <div className="bk-content">
      <button
        ref={popup.button}
        type="button"
        className="st-select"
        aria-haspopup="menu"
        aria-expanded={popup.open}
        onClick={() => popup.setOpen(!popup.open)}
      >
        <span>Content</span>
        <strong>{chosen}</strong>
        <Icon name="down" />
      </button>
      {popup.open && (
        <div
          ref={popup.menu}
          className="bk-menu"
          role="menu"
          tabIndex={-1}
          aria-label="Content"
          onKeyDown={popup.onKeyDown}
        >
          <div role="group" aria-label="From the design">
            <p aria-hidden="true">From the design</p>
            {profiles.map((p) => (
              <Row
                key={p.id}
                label={p.label}
                checked={!set && p.id === profile}
                onPick={() => pick({ profile: p.id, content: undefined })}
              />
            ))}
          </div>
          <div role="group" aria-label="Break UI">
            <p aria-hidden="true">Break UI</p>
            {CONTENT_SETS.map((s) => (
              <Row
                key={s.id}
                label={s.label}
                says={s.says}
                checked={set === s.id}
                onPick={() => pick({ content: s.id })}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
