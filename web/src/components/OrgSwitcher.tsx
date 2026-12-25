/* Which organisation is open, beside the home link: a menu to change it, to reach its members and
   settings, and to make another. With nothing to choose it is the name alone. */
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { runsInstallation, useAccount, type Organisation } from '../app/account.js';
import { openOrganisation, useOpenOrganisation, useOrganisations } from '../app/organisations.js';
import { tip } from './HoverLabel.js';
import { Icon } from './Icon.js';
import { NewOrganisation } from './NewOrganisation.js';
import { usePopup } from './usePopup.js';

interface MenuProps {
  popup: ReturnType<typeof usePopup>;
  open: Organisation;
  makes: boolean;
  onPick: (id: string) => void;
  onNew: () => void;
}

function Menu({ popup, open, makes, onPick, onNew }: MenuProps) {
  const seen = useAccount().data?.organisations ?? [];
  const counted = useOrganisations().data?.organisations;
  const projectsOf = (id: string) => {
    const n = counted?.find((found) => found.id === id)?.projects;
    if (n === undefined) return '';
    return n === 0 ? 'No projects' : `${n.toLocaleString()} ${n === 1 ? 'project' : 'projects'}`;
  };
  return (
    <div
      ref={popup.menu}
      className="more-menu org-menu"
      role="menu"
      aria-label="Organisations"
      tabIndex={-1}
      onKeyDown={popup.onKeyDown}
    >
      <p className="org-menu-head">Organisations</p>
      {seen.map((organisation) => (
        <button
          key={organisation.id}
          type="button"
          role="menuitemradio"
          aria-checked={organisation.id === open.id}
          className="org-row"
          onClick={() => onPick(organisation.id)}
        >
          <b>{organisation.name}</b>
          <span>{projectsOf(organisation.id)}</span>
        </button>
      ))}
      {(open.role === 'admin' || makes) && <span className="org-sep" role="separator" />}
      {open.role === 'admin' && (
        <Link
          role="menuitem"
          className="menu-item"
          to={`/organisations/${encodeURIComponent(open.id)}`}
          onClick={() => popup.setOpen(false)}
        >
          Members and settings
        </Link>
      )}
      {makes && (
        <button type="button" role="menuitem" onClick={onNew}>
          New organisation
        </button>
      )}
    </div>
  );
}

interface Props {
  /** The organisation a screen is about, where the address names it; else the open one. */
  shown?: Organisation | undefined;
  /** After another is chosen. */
  onPick?: ((id: string) => void) | undefined;
}

export function OrgSwitcher({ shown, onPick }: Props) {
  const session = useAccount().data;
  const current = useOpenOrganisation();
  const popup = usePopup();
  const [creating, setCreating] = useState(false);
  const button = useRef<HTMLElement | null>(null);
  const open = shown ?? current;
  if (!session || !open) return null;
  const makes = runsInstallation(session);
  const pick = (id: string) => {
    popup.close();
    openOrganisation(id);
    if (id !== open.id) onPick?.(id);
  };
  const choice = session.organisations.length > 1 || makes || open.role === 'admin';
  return (
    <span className="org-scope">
      <span className="crumb-sep" aria-hidden="true">
        /
      </span>
      {choice ? (
        <button
          ref={popup.button}
          type="button"
          className="org-btn"
          aria-haspopup="menu"
          aria-expanded={popup.open}
          {...(!popup.open && tip('Change organisation'))}
          onClick={() => popup.setOpen(!popup.open)}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowDown') return;
            event.preventDefault();
            popup.setOpen(true);
          }}
        >
          <span className="sr-only">Organisation: </span>
          <b>{open.name}</b>
          <Icon name="down" />
        </button>
      ) : (
        <b className="org-name">{open.name}</b>
      )}
      {popup.open && (
        <Menu
          popup={popup}
          open={open}
          makes={makes}
          onPick={pick}
          onNew={() => {
            button.current = popup.button.current;
            popup.setOpen(false);
            setCreating(true);
          }}
        />
      )}
      {creating && (
        <NewOrganisation
          returnFocus={() => button.current}
          onClose={() => setCreating(false)}
          onMade={(id) => {
            openOrganisation(id);
            onPick?.(id);
          }}
        />
      )}
    </span>
  );
}
