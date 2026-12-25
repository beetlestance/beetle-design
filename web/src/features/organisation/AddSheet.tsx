/* What both ways of Add person share: the dialog, and sending one addition. */
import type { ReactNode, RefObject } from 'react';
import { AccessSheet } from '../../components/AccessSheet.js';
import { useAccessChange } from '../installation/member-data.js';
import { addMember, type Addition } from './data.js';

export interface AddProps {
  organisation: { id: string; name: string };
  owner: boolean;
  returnFocus: () => HTMLElement | null;
  onClose: () => void;
}

/** Sends one addition, and closes once it is in. */
export function useAdd({ organisation, onClose }: AddProps) {
  const change = useAccessChange(async (addition: Addition) => {
    await addMember(organisation.id, addition);
    return 'Added.';
  });
  const add = async (addition: Addition) => {
    if ((await change.run(addition).catch(() => undefined)) !== undefined) onClose();
  };
  return { add, busy: change.busy, problem: change.problem };
}

interface SheetProps extends AddProps {
  busy: boolean;
  incomplete: boolean;
  problem: string;
  initialFocus: RefObject<HTMLInputElement | null>;
  onSubmit: () => void;
  children: ReactNode;
}

export function AddSheet({ children, ...props }: SheetProps) {
  return (
    <AccessSheet title="Add person" confirm="Add" {...props}>
      {children}
    </AccessSheet>
  );
}
