import { Message } from './Message.js';

/** What a tab about people or machines says on a local installation, where there are none. */
export function NetworkOnly({ children }: { children: string }) {
  return (
    <Message art="noaccess" title="Network only">
      <p>{children}</p>
    </Message>
  );
}

export const NOBODY_TO_LET_IN = 'Only this machine opens Beetle Design, so there is nobody to let in.';
