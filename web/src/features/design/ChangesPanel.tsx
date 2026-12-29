/* The Changes tab of the right panel while comparing with an earlier version: what looks different
   on the state on view, then what differs in the files. */
import { Fragment, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { SidePanel } from '../../components/SidePanel.js';
import { shift } from '../../components/motion.js';
import { ApproveFoot } from '../../components/ApproveFoot.js';
import { Message } from '../../components/Message.js';
import { tip } from '../../components/HoverLabel.js';
import type { ChangeItem } from './changes.js';
import { selOf, type Changes } from './useChanges.js';

/** The row's second line: what kind of thing changed and how. */
function aboutOf({ kind, detail }: ChangeItem): string {
  if (kind === 'Looks') return detail;
  if (kind !== 'File') return `${kind} · ${detail}`;
  return detail === 'file changed' ? kind : `File ${detail.replace('file ', '')}`;
}

function Item({ item, current, onPick }: { item: ChangeItem; current: boolean; onPick: () => void }) {
  const line = useRef<HTMLLIElement>(null);
  // The keys may choose one that the rail has scrolled away.
  useEffect(() => {
    if (current) line.current?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  return (
    <li ref={line}>
      <button type="button" className="dz-ch" aria-current={current} onClick={onPick}>
        <span className="dz-sev" aria-hidden="true" />
        <span className="dz-chtitle">{item.title}</span>
        <span className="dz-chdetail">{aboutOf(item)}</span>
      </button>
    </li>
  );
}

function saidOf({ items, failed }: Changes['looks']): string {
  if (!items) return failed ? 'One of the pages cannot be drawn.' : 'Measuring both pages';
  return items.length > 0 ? `${items.length} looking different` : 'Nothing looks different here.';
}

/** While another state is measured the list keeps the height it had, so that what is under it
    stays where it is. */
function useKeptHeight(measured: boolean) {
  const ref = useRef<HTMLUListElement>(null);
  const height = useRef(0);
  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) return;
    list.style.minHeight = measured ? '' : `${height.current}px`;
    if (measured) height.current = list.offsetHeight;
  });
  return ref;
}

/** What the list of what looks different reads; a component has no files listed, so no `files`. */
export type Looked = Pick<Changes, 'looks' | 'files' | 'combo' | 'index' | 'select'>;

/** What the two pages on view show differently, whatever changed it. */
export function LooksList({ changes }: { changes: Looked }) {
  const { looks, files, combo, index, select } = changes;
  const from = files?.length ?? 0;
  const { items = [] } = looks;
  const said = saidOf(looks);
  const list = useKeptHeight(looks.items !== undefined);
  return (
    <section aria-label="Looks different">
      <h3>{looks.items ? `Looks different · ${items.length}` : 'Looks different'}</h3>
      <p>{combo}</p>
      <p role="status" className={items.length > 0 ? 'sr-only' : undefined}>
        {said}
      </p>
      <ul ref={list}>
        {items.map((item, i) => (
          <Fragment key={selOf(item, i)}>
            {item.group !== items[i - 1]?.group && (
              <li className="dz-chgroup">
                <h4>{item.group}</h4>
              </li>
            )}
            <Item item={item} current={from + i === index} onPick={() => select(from + i)} />
          </Fragment>
        ))}
      </ul>
    </section>
  );
}

/** The files' changes: the screen's own, and the rest one press away. */
function FilesList({ changes }: { changes: Changes }) {
  const { files, list, index, failed, select } = changes;
  const { listed, elsewhere, all, toggle } = list;
  return (
    <section aria-label="Changed in the files">
      <h3>{files ? `Changed in the files · ${listed.length}` : 'Changed in the files'}</h3>
      {!files && <p role="status">{failed ? 'The changes could not be read.' : 'Comparing'}</p>}
      {files && listed.length === 0 && <p>{elsewhere > 0 ? 'Nothing differs on this screen.' : 'Nothing differs.'}</p>}
      <ul>
        {listed.map((i) => {
          const item = files?.[i] as ChangeItem;
          return (
            <Item
              key={`${item.file} ${item.anchor?.id ?? item.title}`}
              item={item}
              current={i === index}
              onPick={() => select(i)}
            />
          );
        })}
      </ul>
      {elsewhere > 0 && (
        <button type="button" className="btn ghost" onClick={toggle}>
          {all ? 'This screen only' : `Show ${elsewhere} on other screens`}
        </button>
      )}
    </section>
  );
}

/** With nothing changed in the files or on the page one line says it; with no change in the files
    and the two pages still being measured, one line says that. */
function quietLine({ files, looks, before }: Changes): string | undefined {
  if (files?.length !== 0 || !before) return undefined;
  if (!looks.items) return looks.failed ? undefined : 'Measuring both pages';
  return looks.items.length === 0 ? 'Nothing changed.' : undefined;
}

/** The tab's frame: the tabs and the way to close it, what is listed, and Approve's foot. */
export function ChangesShell(props: { tabs: ReactNode; onClose: () => void; children: ReactNode }) {
  const { tabs, onClose, children } = props;
  return (
    <SidePanel className="rv-comments dz-comments dz-changes" aria-label="Changes">
      <div className="thread-head">
        {tabs}
        <button
          type="button"
          className="icon-btn panel-x"
          aria-label="Close the panel"
          onClick={() => shift(onClose)}
          {...tip('Close the panel')}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {children}
      <ApproveFoot />
    </SidePanel>
  );
}

export function ChangesPanel(props: { changes: Changes; tabs: ReactNode; onClose: () => void }) {
  const { changes, tabs, onClose } = props;
  const { before } = changes;
  const quiet = quietLine(changes);
  return (
    <ChangesShell tabs={tabs} onClose={onClose}>
      {quiet !== undefined && (
        <Message small role="status">
          <p>{quiet}</p>
        </Message>
      )}
      {quiet === undefined && before && <LooksList changes={changes} />}
      {quiet === undefined && <FilesList changes={changes} />}
    </ChangesShell>
  );
}
