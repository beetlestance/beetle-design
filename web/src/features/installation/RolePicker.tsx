import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '../../components/Icon.js';
import { choiceOf, choices, memberLabel, type Choice, type Member } from './member-data.js';

interface Props {
  member: Member;
  /** The Owner gives the Admin role; an Admin sees it offered but off. */
  owner: boolean;
  onPick: (choice: Choice, button: HTMLElement) => void;
}

/** Why a choice is off for this person, if it is. */
function offReason(choice: Choice, member: Member, owner: boolean): string | undefined {
  if (choice !== 'admin') return undefined;
  if (!owner) return 'Only the Owner gives the Admin role';
  return member.status === 'invited' ? 'Only for someone who has signed in' : undefined;
}

function Menu({ member, owner, id, pick }: Omit<Props, 'onPick'> & { id: string; pick: (choice: Choice) => void }) {
  return (
    <div className="ac-menu" id={id} role="group" aria-label="On every project">
      <p className="ac-menu-head">On every project</p>
      {choices.map((choice) => {
        const off = offReason(choice.value, member, owner);
        return (
          <button
            key={choice.value}
            type="button"
            className="menu-item"
            aria-pressed={choice.value === choiceOf(member)}
            disabled={off !== undefined}
            onClick={() => pick(choice.value)}
          >
            <b>{choice.name}</b>
            <span className="dim">{off ?? choice.help}</span>
          </button>
        );
      })}
    </div>
  );
}

/** A person's role on every project, with what each one may do. */
export function RolePicker({ member, owner, onPick }: Props) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return undefined;
    const away = (event: PointerEvent) => {
      if (event.target instanceof Node && !area.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !open) return;
    event.preventDefault();
    setOpen(false);
    button.current?.focus();
  };
  const pick = (choice: Choice) => {
    setOpen(false);
    button.current?.focus();
    if (choice !== choiceOf(member) && button.current) onPick(choice, button.current);
  };
  const current = choices.find((choice) => choice.value === choiceOf(member))?.name;
  return (
    // eslint-disable-next-line jsx-a11y-x/no-static-element-interactions -- Escape closes the menu from anywhere inside it
    <div className="ac-pick" ref={area} onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        className="btn ghost ac-drop"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`Role of ${memberLabel(member)}: ${current}`}
        onClick={() => setOpen(!open)}
      >
        <span>{current}</span>
        <Icon name="down" />
      </button>
      {open && <Menu member={member} owner={owner} id={id} pick={pick} />}
    </div>
  );
}
