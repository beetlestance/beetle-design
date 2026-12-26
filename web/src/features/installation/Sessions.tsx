import type { SessionsResponse } from '@beetle-design/contracts';
import type { SessionItem, SignOutNote, useSignOuts } from './data.js';
import { when } from './member-data.js';

type SignOuts = ReturnType<typeof useSignOuts>;

/** "today, 09:30", "yesterday, 18:02" or the date, inside a sentence. */
const since = (at: string) => when(at).replace(/^(Today|Yesterday)/, (day) => day.toLowerCase());

export function Note({ note }: { note: SignOutNote | undefined }) {
  return (
    <p className={`set-note${note?.tone === 'fail' ? ' is-fail' : ''}`} role="status">
      {note?.text}
    </p>
  );
}

const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

/** A time today by itself; another day with its date. */
function at(iso: string): string {
  const date = new Date(iso);
  return date.toDateString() === new Date().toDateString() ? clock.format(date) : since(iso);
}

function Browser({ session, signOuts }: { session: SessionItem; signOuts: SignOuts }) {
  const signedIn = `Signed in ${at(session.createdAt)}${session.address ? ` from ${session.address}` : ''}`;
  return (
    <li>
      <div>
        <b>{session.browser}</b>
        <div className="dim">{`${signedIn} · ends ${at(session.expiresAt)}`}</div>
      </div>
      {session.current ? (
        <span className="ac-chip">This browser</span>
      ) : (
        <button
          type="button"
          className="btn ghost"
          aria-label={`Sign out ${session.browser}, signed in ${since(session.createdAt)}`}
          aria-disabled={signOuts.busy}
          onClick={() => !signOuts.busy && void signOuts.one(session)}
        >
          Sign out
        </button>
      )}
    </li>
  );
}

/** Every browser this account is signed in on, this one among them. */
function Browsers({ list, network, signOuts }: { list: SessionsResponse; network: boolean; signOuts: SignOuts }) {
  const unlisted = list.total - list.sessions.length;
  const lasts = network ? `signed in · each lasts ${list.sessionHours} hours` : '· opened on this machine';
  return (
    <>
      <p>{`${list.total} browsers ${lasts}`}</p>
      <ul className="sessions" aria-label="Signed-in browsers">
        {list.sessions.map((session) => (
          <Browser key={session.id} session={session} signOuts={signOuts} />
        ))}
      </ul>
      {unlisted > 0 && <p className="dim">{`And ${unlisted} more, the oldest; Sign out everywhere ends them too.`}</p>}
    </>
  );
}

/** This browser's session alone, or the list once there are others. */
export function ThisBrowser(props: { list: SessionsResponse; network: boolean; signOuts: SignOuts }) {
  const { list, network, signOuts } = props;
  const own = list.sessions.find((session) => session.current);
  return (
    <>
      {list.total > 1 ? (
        <Browsers list={list} network={network} signOuts={signOuts} />
      ) : (
        <>
          <b>This browser</b>
          <p className="dim">{own ? `Signed in ${since(own.createdAt)}. Nowhere else.` : 'Nowhere else.'}</p>
        </>
      )}
      {!network && (
        <p className="dim">
          {`Local sessions last ${list.sessionHours} hours. Signing out only closes them; opening the page starts a new one.`}
        </p>
      )}
      <Note note={signOuts.note} />
    </>
  );
}
