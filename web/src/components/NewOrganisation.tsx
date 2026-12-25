import { useRef, useState } from 'react';
import { checkOrganisationResponse } from '@beetle-design/contracts';
import { ApiError, csrfToken, write } from '../app/api.js';
import { useOrganisationsChanged } from '../app/organisations.js';
import { AccessSheet } from './AccessSheet.js';

interface Props {
  returnFocus: () => HTMLElement | null;
  onClose: () => void;
  onMade: (id: string) => void;
}

async function create(name: string) {
  const init = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
    csrf: await csrfToken(),
  };
  return write('/organisations', init, checkOrganisationResponse);
}

/** A name is all a new organisation needs. */
export function NewOrganisation({ returnFocus, onClose, onMade }: Props) {
  const field = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const changed = useOrganisationsChanged();
  const submit = async () => {
    setBusy(true);
    setProblem('');
    try {
      const made = await create(name.trim());
      // The session must name it before it can be the open one.
      await changed();
      onClose();
      onMade(made.id);
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Beetle Design is not answering.');
      setBusy(false);
    }
  };
  return (
    <AccessSheet
      title="New organisation"
      confirm="Create organisation"
      busy={busy}
      small
      problem={problem}
      initialFocus={field}
      returnFocus={returnFocus}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <label className="ac-field">
        <span className="ac-label">Name</span>
        <input
          ref={field}
          className="vw-input"
          type="text"
          value={name}
          maxLength={60}
          required
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
        />
      </label>
    </AccessSheet>
  );
}
