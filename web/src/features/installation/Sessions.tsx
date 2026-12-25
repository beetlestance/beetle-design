import type { SessionsResponse } from '@beetle-design/contracts';
import type { SessionItem, SignOutNote, useSignOuts } from './data.js';
import { when } from './member-data.js';

type SignOuts = ReturnType<typeof useSignOuts>;

/** "today, 09:30", "yesterday, 18:02" or the date, inside a sentence. */
const since = (at: string) => when(at).replace(/^(Today|Yesterday)/, (day) => day.toLowerCase());

function elsewhere(others: number): string {
  if (others === 0) return 'Nowhere else.';
  return `Also signed in on ${others} other ${others === 1 ? 'browser' : 'browsers'}.`;
}

export function Note({ note }: { note: SignOutNote | undefined }) {
  return (
    <p className={`set-note${note?.tone === 'fail' ? ' is-fail' : ''}`} role="status">
      {note?.text}
    </p>
  );
}

function OtherBrowser({ session, signOuts }: { session: SessionItem; signOuts: SignOuts }) {
  const signedIn = since(session.createdAt);
  return (
    <li>
      <div>
        <b>{session.browser}</b>
        <div className="dim">{`Signed in ${signedIn}${session.address ? ` from ${session.address}` : ''}`}</div>
      </div>
      <button
        type="button"
        className="btn plain"
        aria-label={`Sign out ${session.browser}, signed in ${signedIn}`}
        aria-disabled={signOuts.busy}
        onClick={() => !signOuts.busy && void signOuts.one(session)}
      >
        Sign out
      </button>
    </li>
  );
}

/** The account's other sessions, each with Sign out; nothing when there are none. */
function Elsewhere({ list, signOuts }: { list: SessionsResponse; signOuts: SignOuts }) {
  const others = list.sessions.filter((session) => !session.current);
  if (others.length === 0) return null;
  const unlisted = list.total - list.sessions.length;
  return (
    <>
      <ul className="sessions" aria-label="Other signed-in browsers">
        {others.map((session) => (
          <OtherBrowser key={session.id} session={session} signOuts={signOuts} />
        ))}
      </ul>
      {unlisted > 0 && <p className="dim">{`And ${unlisted} more, the oldest; Sign out everywhere ends them too.`}</p>}
    </>
  );
}

/** This browser's session, and this account's others under it. */
export function ThisBrowser(props: { list: SessionsResponse; network: boolean; signOuts: SignOuts }) {
  const { list, network, signOuts } = props;
  const own = list.sessions.find((session) => session.current);
  const others = elsewhere(Math.max(0, list.total - 1));
  return (
    <>
      <b>This browser</b>
      <p className="dim">{own ? `Signed in ${since(own.createdAt)}. ${others}` : others}</p>
      <Elsewhere list={list} signOuts={signOuts} />
      {!network && (
        <p className="dim">
          {`Local sessions last ${list.sessionHours} hours. Signing out only closes them; opening the page starts a new one.`}
        </p>
      )}
      <Note note={signOuts.note} />
    </>
  );
}
