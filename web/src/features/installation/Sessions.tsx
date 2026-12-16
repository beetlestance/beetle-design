import type { SessionsResponse } from '@beetle-design/contracts';
import { dated, endsAt, type SessionItem, type SignOutNote, type useSignOuts } from './data.js';

type SignOuts = ReturnType<typeof useSignOuts>;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function SessionRow({ session, signOuts }: { session: SessionItem; signOuts: SignOuts }) {
  const from = session.address ? ` from ${session.address}` : '';
  return (
    <li>
      <div>
        <b>{session.browser}</b>
        {session.current && <span className="tag">This browser</span>}
        <div className="dim">
          {`Signed in ${dated.format(new Date(session.createdAt))}${from} · ends ${endsAt(session)}`}
        </div>
      </div>
      {!session.current && (
        <button
          type="button"
          className="btn plain"
          aria-label={`Sign out ${session.browser}, signed in ${dated.format(new Date(session.createdAt))}`}
          aria-disabled={signOuts.busy}
          onClick={() => !signOuts.busy && void signOuts.one(session)}
        >
          Sign out
        </button>
      )}
    </li>
  );
}

export function Note({ note }: { note: SignOutNote | undefined }) {
  return (
    <p className={`set-note${note?.tone === 'fail' ? ' is-fail' : ''}`} role="status">
      {note?.text}
    </p>
  );
}

/** Sessions on a network installation: how many, how long each lasts, and each one with Sign out. */
export function NetworkSessions({ list, signOuts }: { list: SessionsResponse; signOuts: SignOuts }) {
  return (
    <>
      <b>{plural(list.total, 'browser signed in', 'browsers signed in')}</b>
      {` · each lasts ${list.sessionHours} hours`}
      <ul className="sessions" aria-label="Signed-in browsers">
        {list.sessions.map((session) => (
          <SessionRow key={session.id} session={session} signOuts={signOuts} />
        ))}
      </ul>
      {list.total > list.sessions.length && (
        <p className="dim">{`And ${list.total - list.sessions.length} more, the oldest; Sign out everywhere ends them too.`}</p>
      )}
      <Note note={signOuts.note} />
    </>
  );
}

/** Sessions on a local installation: nobody signs in, so only how many browsers have one. */
export function LocalSessions({ list, signOuts }: { list: SessionsResponse; signOuts: SignOuts }) {
  return (
    <>
      <b>{plural(list.total, 'browser', 'browsers')}</b>
      {' · opened on this machine'}
      <p className="dim">
        {`Local sessions last ${list.sessionHours} hours. Signing out only closes them; opening the page starts a new one.`}
      </p>
      <Note note={signOuts.note} />
    </>
  );
}
