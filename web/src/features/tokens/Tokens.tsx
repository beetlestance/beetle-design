/* The token list: one's own, and everyone's for the Owner and Admins (decision 022, stage 3;
   docs/design/reference/access-tokens-*). */
import { useRef, useState } from 'react';
import { runsInstallation, useAccount } from '../../app/account.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { day, problemOf, when } from '../installation/member-data.js';
import { CreateToken } from './CreateToken.js';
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
        <span className="ac-narrow">Expires </span>
        {soon && <span className="ac-dot is-warn" aria-hidden="true" />}
        <time dateTime={token.expiresAt}>{day.format(new Date(token.expiresAt))}</time>
        {soon && <span className="sr-only"> (soon)</span>}
      </span>
      <span className="dim">
        <span className="ac-narrow">Last used: </span>
        {when(token.lastUsedAt)}
      </span>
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

function TokenList({ everyone }: { everyone: boolean }) {
  const query = useTokens(everyone);
  const tokens = query.data?.pages.flatMap((page) => page.tokens) ?? [];
  const [revoking, setRevoking] = useState<Token>();
  const opener = useRef<HTMLElement | null>(null);
  const list = useRef<HTMLUListElement>(null);
  return (
    <>
      {query.isError && (
        <p className="up-problem" role="alert">
          {problemOf(query.error)}
        </p>
      )}
      <ul className="hp-list" aria-label="Tokens" ref={list}>
        <li className="ac-row ac-tokens ac-th" aria-hidden="true">
          <span>Token</span>
          <span>Permissions</span>
          <span>Expires</span>
          <span>Last used</span>
        </li>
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
        {query.data && tokens.length === 0 && <li className="ac-row dim">No tokens yet.</li>}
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

export function Tokens() {
  const admin = runsInstallation(useAccount().data);
  const [everyone, setEveryone] = useState(false);
  return (
    <>
      <div className="ac-bar">
        <CreateToken />
      </div>
      <div className="ac-sub">
        {admin && (
          <div className="seg tray" role="group" aria-label="Whose tokens">
            <button type="button" aria-pressed={!everyone} onClick={() => setEveryone(false)}>
              Yours
            </button>
            <button type="button" aria-pressed={everyone} onClick={() => setEveryone(true)}>
              Everyone’s
            </button>
          </div>
        )}
        <span className="dim">
          A token reaches the projects its owner can, and never does more than their role there.
        </span>
      </div>
      <TokenList everyone={admin && everyone} />
    </>
  );
}
