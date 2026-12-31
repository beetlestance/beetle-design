import { useRef, useState } from 'react';
import { ApiError, unconfirmedWrite } from './api.js';

type Submission = { state: 'ready' | 'sending' } | { state: 'failed'; problem: string };

const uncertain = 'Could not confirm the change. Check the latest list before trying again.';

/** A form submission never replays a write. Refresh after a lost answer, keeping the form
    open. Deliver a confirmed result directly, so a token secret never enters a query cache. */
export function useConfirmedWrite<T>(
  send: () => Promise<T>,
  refresh: () => Promise<unknown> | void,
  done: (result: T) => void,
  unknownResult = uncertain,
) {
  const [submission, set] = useState<Submission>({ state: 'ready' });
  const running = useRef(false);
  const submit = async () => {
    if (running.current) return;
    running.current = true;
    set({ state: 'sending' });
    try {
      const result = await send();
      await refresh();
      done(result);
      set({ state: 'ready' });
    } catch (error) {
      if (unconfirmedWrite(error)) {
        void refresh();
        set({ state: 'failed', problem: unknownResult });
      } else {
        set({
          state: 'failed',
          problem: error instanceof ApiError ? error.message : 'Could not complete the request.',
        });
      }
    } finally {
      running.current = false;
    }
  };
  return {
    busy: submission.state === 'sending',
    problem: submission.state === 'failed' ? submission.problem : '',
    submit,
  };
}
