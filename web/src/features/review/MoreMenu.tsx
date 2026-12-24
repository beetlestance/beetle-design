/* The narrow layout's top bar (760 px and under): one "⋯" button at the end of the path, opening a
   menu with what the wide layout keeps in separate pills: the project and revision, Compare with,
   the screens, the theme, the Guide, Keyboard shortcuts and the Show labels switch. A menu button like Compare with:
   Enter, Space or ↓ open it on the first item, ↑ ↓ Home End move, Escape closes it back on the
   button. */
import { useEffect, useId, useState, type ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { setLabels, useLabels, useShortcutSettings } from '../../components/settings.js';
import { ariaKey, keyCaps } from '../../components/shortcuts.js';
import { chooseTheme, useTheme, type Theme } from '../../components/Theme.js';
import { usePopup } from '../../components/usePopup.js';
import { CompareChoices, offReason, useBeforeLabel } from './compare/ComparePicker.js';
import { ShortcutsDialog } from './help/ShortcutsDialog.js';
import type { ReviewModel } from './model.js';
import { SCREENS, useScreen, type Screen } from './ScreenTabs.js';

type Popup = ReturnType<typeof usePopup>;

export const MoreIcon = () => (
  <svg viewBox="0 0 24 24" className="ico" aria-hidden="true">
    <circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" />
  </svg>
);

const THEMES: [Theme, string][] = [
  ['dark', 'Dark'],
  ['light', 'Light'],
];

/** Key caps for a shortcut, read out as its key shortcut. */
function Keys({ id }: { id: string }) {
  const settings = useShortcutSettings();
  return (
    <span className="more-keys" aria-hidden="true">
      {keyCaps(id, settings)?.map((cap) => (
        <kbd key={cap}>{cap}</kbd>
      ))}
    </span>
  );
}

function Screens({ popup }: { popup: Popup }) {
  const [screen, go] = useScreen();
  const settings = useShortcutSettings();
  return (
    <div role="group" aria-label="Screens">
      <p className="more-head" aria-hidden="true">
        Screens
      </p>
      {SCREENS.map(([id, name], i) => (
        <button
          key={id}
          type="button"
          role="menuitemradio"
          aria-checked={screen === id}
          aria-keyshortcuts={ariaKey(String(i + 1), settings)}
          onClick={() => {
            if (screen !== id) go(id as Screen);
            popup.close();
          }}
        >
          {name}
          <Keys id={String(i + 1)} />
        </button>
      ))}
    </div>
  );
}

function ThemeRow() {
  const theme = useTheme();
  return (
    <div className="more-row" role="group" aria-label="Theme">
      <span aria-hidden="true">Theme</span>
      <span className="more-seg">
        {THEMES.map(([id, name]) => (
          <button
            key={id}
            type="button"
            role="menuitemradio"
            aria-checked={theme === id}
            onClick={() => chooseTheme(id)}
          >
            {name}
          </button>
        ))}
      </span>
    </div>
  );
}

/** The Help menu's Show labels switch, the same setting; the menu stays open as it is flipped. */
function LabelsSwitch() {
  const labels = useLabels();
  const nameId = useId();
  const noteId = useId();
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={labels}
      aria-labelledby={nameId}
      aria-describedby={noteId}
      className="help-labels"
      onClick={() => setLabels(!labels)}
    >
      <span className="help-labels-text">
        <span id={nameId} className="help-labels-name">
          Show labels
        </span>
        <span id={noteId} className="help-note">
          A name under every icon. Kept in this browser.
        </span>
      </span>
      <span className="switch" aria-hidden="true" />
    </button>
  );
}

interface ItemsProps {
  popup: Popup;
  project: string;
  model: ReviewModel | undefined;
  onGuide: (() => void) | undefined;
  onShortcuts: () => void;
  /** One more item of the screen's own, under the project. */
  extra?: { label: string; onPick: () => void } | undefined;
}

/** With a revision loaded: the project and revision, and Compare with, which swaps the menu's
    items for the earlier revisions. */
function ModelItems(props: {
  popup: Popup;
  model: ReviewModel;
  project: string;
  extra: ItemsProps['extra'];
  children: ReactNode;
}) {
  const { popup, model, project, extra, children } = props;
  const { link, earlier } = useBeforeLabel(project, model);
  const [comparing, setComparing] = useState(false);
  const off = link.before ? '' : offReason(earlier);
  useEffect(() => {
    if (comparing) popup.menu.current?.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)')?.focus();
  }, [comparing, popup.menu]);
  if (comparing)
    return (
      <CompareChoices
        earlier={earlier}
        before={link.before}
        popup={popup}
        onPick={(id) => link.setBefore(id, model.revision.id)}
      />
    );
  return (
    <>
      <p className="more-proj">
        <b>{model.project.name}</b> <span>· revision {model.revision.label}</span>
      </p>
      {extra && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            popup.close();
            extra.onPick();
          }}
        >
          {extra.label}
        </button>
      )}
      <button
        type="button"
        role="menuitem"
        disabled={off !== ''}
        title={off || undefined}
        onClick={() => setComparing(true)}
      >
        {off ? off.split(':')[0] : 'Compare with a revision…'}
      </button>
      <span className="more-sep" role="separator" />
      {children}
    </>
  );
}

function Rest({ popup, onGuide, onShortcuts }: Pick<ItemsProps, 'popup' | 'onGuide' | 'onShortcuts'>) {
  return (
    <>
      <Screens popup={popup} />
      <span className="more-sep" role="separator" />
      <ThemeRow />
      <span className="more-sep" role="separator" />
      <button
        type="button"
        role="menuitem"
        disabled={!onGuide}
        aria-keyshortcuts="?"
        onClick={() => {
          popup.close();
          onGuide?.();
        }}
      >
        Guide
        <Keys id="?" />
      </button>
      <button type="button" role="menuitem" onClick={onShortcuts}>
        Keyboard shortcuts
      </button>
      <span className="more-sep" role="separator" />
      <LabelsSwitch />
    </>
  );
}

function Items({ popup, project, model, onGuide, onShortcuts, extra }: ItemsProps) {
  const rest = <Rest popup={popup} onGuide={onGuide} onShortcuts={onShortcuts} />;
  if (model)
    return (
      <ModelItems popup={popup} model={model} project={project} extra={extra}>
        {rest}
      </ModelItems>
    );
  return (
    <>
      <p className="more-proj">
        <b>{project}</b>
      </p>
      {rest}
    </>
  );
}

/** Without `onGuide` (the revision loading) the Guide item is disabled, as Help is. */
export function MoreMenu(props: {
  project: string;
  model?: ReviewModel | undefined;
  onGuide?: (() => void) | undefined;
  extra?: ItemsProps['extra'];
}) {
  const popup = usePopup();
  const menuId = useId();
  const [shortcuts, setShortcuts] = useState(false);
  return (
    <span className="more-picker">
      <button
        ref={popup.button}
        type="button"
        className="icon-btn more-btn"
        aria-label="More: project, screens, theme and help"
        aria-haspopup="menu"
        aria-expanded={popup.open}
        aria-controls={popup.open ? menuId : undefined}
        {...tip('More: project, screens, theme and help')}
        onClick={() => popup.setOpen(!popup.open)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown') return;
          event.preventDefault();
          popup.setOpen(true);
        }}
      >
        <MoreIcon />
      </button>
      {popup.open && (
        <div
          id={menuId}
          ref={popup.menu}
          className="more-menu"
          role="menu"
          tabIndex={-1}
          aria-label="More"
          onKeyDown={popup.onKeyDown}
        >
          <Items
            popup={popup}
            project={props.project}
            model={props.model}
            onGuide={props.onGuide}
            extra={props.extra}
            onShortcuts={() => {
              popup.close();
              setShortcuts(true);
            }}
          />
        </div>
      )}
      {shortcuts && <ShortcutsDialog onClose={() => setShortcuts(false)} returnFocus={() => popup.button.current} />}
    </span>
  );
}
