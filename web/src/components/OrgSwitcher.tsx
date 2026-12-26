/* Which organisation is open, beside the home link: a menu to change it, to reach its members and
   settings, and to make another. With nothing to choose it is the name alone. */
import { useRef, useState } from 'react';
import { runsInstallation, useAccount, type Organisation } from '../app/account.js';
import { openOrganisation, useOpenOrganisation, useOrganisations } from '../app/organisations.js';
import { Icon } from './Icon.js';
import { NewOrganisation } from './NewOrganisation.js';
import { MenuButton, type MenuEntry } from './Menu.js';

interface Rows {
  open: Organisation;
  makes: boolean;
  onPick: (id: string) => void;
  onNew: (button: HTMLButtonElement) => void;
}

function useRows({ open, makes, onPick, onNew }: Rows): MenuEntry[] {
  const seen = useAccount().data?.organisations ?? [];
  const counted = useOrganisations().data?.organisations;
  const projectsOf = (id: string) => {
    const n = counted?.find((found) => found.id === id)?.projects;
    if (n === undefined) return '';
    return n === 0 ? 'No projects' : `${n.toLocaleString()} ${n === 1 ? 'project' : 'projects'}`;
  };
  const rows: MenuEntry[] = seen.map((organisation) => ({
    id: organisation.id,
    name: organisation.name,
    status: projectsOf(organisation.id),
    checked: organisation.id === open.id,
    onPick: () => onPick(organisation.id),
  }));
  if (open.role === 'admin' || makes) rows.push('line');
  if (open.role === 'admin')
    rows.push({ id: 'settings', name: 'Members and settings', to: `/organisations/${encodeURIComponent(open.id)}` });
  if (makes) rows.push({ id: 'new', name: 'New organisation', onPick: onNew });
  return rows;
}

interface Props {
  /** The organisation a screen is about, where the address names it; else the open one. */
  shown?: Organisation | undefined;
  /** After another is chosen. */
  onPick?: ((id: string) => void) | undefined;
}

function Switch(props: Rows) {
  const entries = useRows(props);
  return (
    <MenuButton className="org-btn" hover="Change organisation" menu={{ heading: 'Organisations', entries }}>
      <span className="sr-only">Organisation: </span>
      <b>{props.open.name}</b>
      <Icon name="down" />
    </MenuButton>
  );
}

export function OrgSwitcher({ shown, onPick }: Props) {
  const session = useAccount().data;
  const current = useOpenOrganisation();
  const [creating, setCreating] = useState(false);
  const button = useRef<HTMLElement | null>(null);
  const open = shown ?? current;
  if (!session || !open) return null;
  const makes = runsInstallation(session);
  const pick = (id: string) => {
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
        <Switch
          open={open}
          makes={makes}
          onPick={pick}
          onNew={(opener) => {
            button.current = opener;
            setCreating(true);
          }}
        />
      ) : (
        <b className="org-name">{open.name}</b>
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
