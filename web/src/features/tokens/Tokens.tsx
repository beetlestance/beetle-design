/* The token list: one's own, and everyone's for the Owner and Admins (decision 022, stage 3;
   docs/design/reference/access-tokens-*). */
import { useRef, useState, type ReactNode } from 'react';
import { runsInstallation, useAccount } from '../../app/account.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { day, problemOf, when } from '../installation/member-data.js';
import { Message } from '../../components/Message.js';
import { useCreateToken } from './CreateToken.js';
import { permissionName, revokeToken, useTokens, useTokensChanged, type Token } from './data.js';

/** Marked when it has two weeks or less left. */
const soonMs = 14 * 24 * 3_600_000;

const made = (token: Token) => {
  if (token.how === 'mcp') return `Created ${day.format(new Date(token.createdAt))} by app sign-in`;
  const hint = token.hint ? ` · bd_…${token.hint}` : '';
  return `Created ${day.format(new Date(token.createdAt))}${hint}`;
};

function Row({ token, everyone, onRevoke }: { token: Token; everyone: boolean; onRevoke: () => void }) {
  const soon = Date.parse(token.expiresAt) - Date.now() <= soonMs;
  return (
    <li className="ac-row ac-tokens">
      <span>
        <b>{token.name}</b>
        <span className="dim ac-sub-line">
          {everyone ? `${token.person} · ` : ''}
          {made(token)}
        </span>
      </span>
      <span className="ac-chips">
        {token.permissions.map((permission) => (
          <span key={permission} className="ac-chip">
            {permissionName(permission)}
          </span>
        ))}
      </span>
      <span>
        {soon && <span className="ac-dot is-warn" aria-hidden="true" />}
        <time dateTime={token.expiresAt}>{day.format(new Date(token.expiresAt))}</time>
        {soon && <span className="sr-only"> (soon)</span>}
      </span>
      <span className="dim">{when(token.lastUsedAt)}</span>
      {token.revocable ? (
        <button type="button" className="btn plain" aria-label={`Revoke ${token.name}`} onClick={onRevoke}>
          Revoke
        </button>
      ) : (
        <span className="dim">Owner only</span>
      )}
    </li>
  );
}

/** Confirms one revocation; focus returns to the row's button, or to the list once it is gone. */
function Revoke({ token, returnFocus, onClose }: RevokeProps) {
  const changed = useTokensChanged();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const revoke = async () => {
    setBusy(true);
    setProblem('');
    try {
      await revokeToken(token);
      await changed();
      onClose();
    } catch (error) {
      setProblem(problemOf(error));
      setBusy(false);
    }
  };
  return (
    <ConfirmDialog
      title={`Revoke ${token.name}?`}
      confirm="Revoke"
      busyLabel="Revoking"
      busy={busy}
      problem={problem}
      onConfirm={() => void revoke()}
      onCancel={onClose}
      returnFocus={returnFocus}
    >
      <p>Anything using this token stops working at once. This cannot be undone.</p>
    </ConfirmDialog>
  );
}

interface RevokeProps {
  token: Token;
  returnFocus: () => HTMLElement | null;
  onClose: () => void;
}

interface ListProps {
  everyone: boolean;
  query: ReturnType<typeof useTokens>;
  tokens: readonly Token[];
}

function TokenList({ everyone, query, tokens }: ListProps) {
  const [revoking, setRevoking] = useState<Token>();
  const opener = useRef<HTMLElement | null>(null);
  const list = useRef<HTMLUListElement>(null);
  return (
    <>
      <ul className="hp-list" aria-label="Tokens" ref={list}>
        {tokens.length > 0 && (
          <li className="ac-row ac-tokens ac-th" aria-hidden="true">
            <span>Token</span>
            <span>Permissions</span>
            <span>Expires</span>
            <span>Last used</span>
          </li>
        )}
        {tokens.map((token) => (
          <Row
            key={token.id}
            token={token}
            everyone={everyone}
            onRevoke={() => {
              opener.current = document.activeElement as HTMLElement | null;
              setRevoking(token);
            }}
          />
        ))}
        {query.data && tokens.length === 0 && <li className="ac-row ac-none dim">No tokens yet</li>}
      </ul>
      {query.hasNextPage && (
        <button type="button" className="btn ghost" onClick={() => void query.fetchNextPage()}>
          Load more
        </button>
      )}
      {revoking && (
        <Revoke
          token={revoking}
          returnFocus={() => (opener.current?.isConnected ? opener.current : list.current)}
          onClose={() => setRevoking(undefined)}
        />
      )}
    </>
  );
}

const Failure = ({ error }: { error: Error | null }) =>
  error && (
    <p className="up-problem" role="alert">
      {problemOf(error)}
    </p>
  );

const NoTokens = ({ create }: { create: ReactNode }) => (
  <Message art="empty" title="No tokens yet" actions={create}>
    <p>A token lets a script or an agent act as you.</p>
  </Message>
);

function Whose({ everyone, onPick }: { everyone: boolean; onPick: (everyone: boolean) => void }) {
  return (
    <div className="seg tray" role="group" aria-label="Whose tokens">
      <button type="button" aria-pressed={!everyone} onClick={() => onPick(false)}>
        Yours
      </button>
      <button type="button" aria-pressed={everyone} onClick={() => onPick(true)}>
        Everyone’s
      </button>
    </div>
  );
}

const REACH = 'A token reaches the projects its owner can, and never does more than their role there.';

/** Whose tokens, what a token can reach, and Create; `alone` empty leaves Create to the message. */
function TokenBar(props: { whose: ReactNode; create: ReactNode }) {
  return (
    <div className="ac-bar">
      {props.whose}
      {props.create && <span className="ac-what">{REACH}</span>}
      {props.create}
    </div>
  );
}

/** One's own tokens and, for who runs the installation, everyone's. `alone` when nothing else is
    on the page: an empty list is then the page's message, which holds the one Create token. */
export function Tokens({ alone = false }: { alone?: boolean }) {
  const admin = runsInstallation(useAccount().data);
  const [everyone, setEveryone] = useState(false);
  const shownEveryone = admin && everyone;
  const query = useTokens(shownEveryone);
  const tokens = query.data?.pages.flatMap((page) => page.tokens) ?? [];
  const create = useCreateToken();
  const empty = alone && query.data !== undefined && tokens.length === 0;
  return (
    <>
      <TokenBar
        whose={admin && <Whose everyone={everyone} onPick={setEveryone} />}
        create={empty ? null : create.button}
      />
      <Failure error={query.error} />
      {empty ? (
        <NoTokens create={create.button} />
      ) : (
        <TokenList everyone={shownEveryone} query={query} tokens={tokens} />
      )}
      {create.dialogs}
    </>
  );
}
