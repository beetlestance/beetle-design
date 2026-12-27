/* Keyboard shortcuts (viewer accessibility plan, WCAG 2.1.4): every single-key shortcut, grouped,
   each one changeable (letters) or off, and a switch for all of them. Off, the same keys work with
   Alt+Shift (Option+Shift on a Mac). Kept in this browser. */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Dialog } from '../../../components/Dialog.js';
import { tip } from '../../../components/HoverLabel.js';
import { Icon } from '../../../components/Icon.js';
import { pauseShortcuts, saveShortcuts, useShortcutSettings } from '../../../components/settings.js';
import {
  checkRemap,
  currentKeys,
  DEFAULT_SETTINGS,
  SHORTCUTS,
  type Shortcut,
  type ShortcutGroup,
  type ShortcutSettings,
} from '../../../components/shortcuts.js';

const COLUMNS: ShortcutGroup[][] = [
  ['Move', 'Review'],
  ['View', 'Compare', 'Matrix'],
];

const MODIFIERS = new Set(['Shift', 'Alt', 'Control', 'Meta', 'AltGraph', 'CapsLock']);

export function Switch(props: {
  on: boolean;
  label: string;
  describedBy?: string;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-checked={props.on}
      aria-label={props.label}
      aria-describedby={props.describedBy}
      disabled={props.disabled}
      onClick={props.onToggle}
    />
  );
}

/** The settings with shortcut `id` given `key`; its own default key drops the change. */
function withKey(settings: ShortcutSettings, s: Shortcut, key: string): ShortcutSettings {
  const keys = { ...settings.keys, [s.id]: key };
  if (s.keys[0] === key) delete keys[s.id];
  return { ...settings, keys };
}

const withOff = (settings: ShortcutSettings, id: string, off: boolean): ShortcutSettings => ({
  ...settings,
  off: off ? [...settings.off, id] : settings.off.filter((x) => x !== id),
});

/** The key being changed: the next key pressed is checked, and taken if no other shortcut has it. */
function Capture(props: { s: Shortcut; settings: ShortcutSettings; onDone: () => void; problemId: string }) {
  const { s, settings, onDone } = props;
  const [problem, setProblem] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (MODIFIERS.has(event.key) || event.key === 'Tab') return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') return onDone();
    const key = /^[A-Z]$/.test(event.key) ? event.key.toLowerCase() : event.key;
    const result = checkRemap(s.id, key, settings);
    if (!result.ok) return setProblem(result.reason);
    saveShortcuts(withKey(settings, s, key));
    onDone();
  };
  return (
    <>
      <input
        ref={input}
        className="sc-capture"
        readOnly
        aria-label={`New key for ${s.label}`}
        aria-describedby={problem ? props.problemId : undefined}
        placeholder="Press a key…"
        onKeyDown={onKeyDown}
      />
      {problem && (
        <span id={props.problemId} className="sc-problem" role="alert">
          <span className="sc-dot" aria-hidden="true" />
          {problem}
        </span>
      )}
    </>
  );
}

function Caps({ s, settings }: { s: Shortcut; settings: ShortcutSettings }) {
  const key = s.shown ?? currentKeys(s, settings)[0];
  return (
    <span className="sc-keys">
      {!settings.single && (
        <>
          <kbd>Alt</kbd>
          <kbd>Shift</kbd>
        </>
      )}
      <kbd>{key}</kbd>
    </span>
  );
}

function Row(props: { s: Shortcut; settings: ShortcutSettings; editing: boolean; onEdit: (on: boolean) => void }) {
  const { s, settings, editing, onEdit } = props;
  const problemId = useId();
  const off = settings.off.includes(s.id);
  const change = s.remap ? (
    <button
      type="button"
      className="btn ghost sc-small"
      data-change={s.id}
      aria-label={`Change the key for ${s.label}`}
      disabled={!settings.single || off}
      onClick={() => onEdit(true)}
    >
      Change
    </button>
  ) : (
    <span className="sc-fixed">one key each</span>
  );
  return (
    <li className={`sc-row${(off || !settings.single) && !editing ? ' is-off' : ''}${editing ? ' is-edit' : ''}`}>
      {editing ? (
        <Capture s={s} settings={settings} problemId={problemId} onDone={() => onEdit(false)} />
      ) : (
        <Caps s={s} settings={settings} />
      )}
      <span className="sc-what">{s.label}</span>
      {editing ? (
        <button type="button" className="btn ghost sc-small" onClick={() => onEdit(false)}>
          Cancel
        </button>
      ) : (
        <>
          {change}
          <Switch
            on={!off}
            label={`${s.label} shortcut`}
            disabled={!settings.single}
            onToggle={() => saveShortcuts(withOff(settings, s.id, !off))}
          />
        </>
      )}
    </li>
  );
}

function Groups(props: { settings: ShortcutSettings; edit: string | undefined; setEdit: (id?: string) => void }) {
  const { settings, edit, setEdit } = props;
  const onEdit = (s: Shortcut) => (on: boolean) => {
    setEdit(on ? s.id : undefined);
    // Back on the row's Change button once the key is taken or the change cancelled.
    if (!on) setTimeout(() => document.querySelector<HTMLElement>(`[data-change="${s.id}"]`)?.focus(), 0);
  };
  return (
    <div className="sc-cols dialog-list">
      {COLUMNS.map((groups) => (
        <div key={groups[0]}>
          {groups.map((group) => (
            <section key={group} className="sc-group">
              <h3>{group}</h3>
              <ul>
                {SHORTCUTS.filter((s) => s.group === group).map((s) => (
                  <Row key={s.id} s={s} settings={settings} editing={edit === s.id} onEdit={onEdit(s)} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ))}
    </div>
  );
}

export function ShortcutsDialog({
  onClose,
  returnFocus,
}: {
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
}) {
  const settings = useShortcutSettings();
  const [edit, setEdit] = useState<string>();
  const first = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const noteId = useId();
  useEffect(() => {
    pauseShortcuts(true);
    return () => pauseShortcuts(false);
  }, []);
  return (
    <Dialog
      wide
      className="sc-dialog"
      labelledBy={titleId}
      canClose
      onClose={onClose}
      initialFocus={first}
      returnFocus={returnFocus}
    >
      <div className="sheet-head">
        <h2 id={titleId}>Keyboard shortcuts</h2>
        <button
          ref={first}
          type="button"
          className="icon-btn sheet-close"
          aria-label="Close"
          {...tip('Close (Escape)')}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>
      <div className="sc-master">
        <Switch
          on={settings.single}
          label="Single-key shortcuts"
          describedBy={noteId}
          onToggle={() => {
            setEdit(undefined);
            saveShortcuts({ ...settings, single: !settings.single });
          }}
        />
        <div>
          <b>Single-key shortcuts</b>
          <p id={noteId} className="sc-note">
            {settings.single
              ? 'One key, no modifier. '
              : 'Off; use the buttons or Alt+Shift + key (Option+Shift on a Mac). '}
            Shortcuts never act while you type in a comment or a field.
          </p>
        </div>
      </div>
      <Groups settings={settings} edit={edit} setEdit={setEdit} />
      <div className="sc-foot">
        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            setEdit(undefined);
            saveShortcuts(DEFAULT_SETTINGS);
          }}
        >
          Reset to defaults
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Done
        </button>
      </div>
    </Dialog>
  );
}
