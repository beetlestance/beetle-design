/* The right panel of a component: what uses it, and its comments, as tabs. */
import { useState } from 'react';
import type { Anchor } from '../../../frame/protocol.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { Message } from '../../components/Message.js';
import { variantSaid, type ComponentUses, type Kind } from './componentUses.js';
import { DesignComments } from './DesignComments.js';
import { DesignComposer } from './DesignComposer.js';
import { GoneComments } from './GoneComments.js';
import { PanelTabs } from './PanelTabs.js';
import { ScreenLinks } from './UsedBy.js';
import { unresolvedHere, type Reviewing } from './useReviewing.js';
import type { ReadyWorkspace } from './workspace.js';

/** A kind with its count, folding open to the screens that use it. */
function KindRow({ kind }: { kind: Kind }) {
  const [open, setOpen] = useState(false);
  const on = [...kind.on].map(([screen, times]) => ({ screen, times }));
  return (
    <div className="ins-group ins-used">
      <button type="button" className="ins-line" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="down" />
        <span>{variantSaid(kind.variant) || 'Plain'}</span>
        <span className="ins-raw">
          {kind.uses}
          <span className="sr-only">{kind.uses === 1 ? ' use' : ' uses'}</span>
        </span>
      </button>
      {open && <ScreenLinks on={on} />}
    </div>
  );
}

/** Every kind, those not drawn too; one kind needs no row of its own. */
function Uses({ uses }: { uses: ComponentUses }) {
  if (uses.screens.length === 0)
    return (
      <Message small>
        <p>No screen uses it.</p>
      </Message>
    );
  if (uses.kinds.length > 1) return uses.kinds.map((kind) => <KindRow key={kind.variant} kind={kind} />);
  return (
    <div className="ins-group ins-used is-flat">
      <ScreenLinks on={uses.screens} />
    </div>
  );
}

export function ComponentPanel(props: {
  workspace: ReadyWorkspace;
  name: string;
  uses: ComponentUses;
  reviewing: Reviewing;
  elements: Anchor[];
}) {
  const { workspace, name, uses, reviewing, elements } = props;
  const { panel, setPanel, writing } = reviewing;
  const tabs = (
    <PanelTabs
      uses
      tab={panel === 'uses' ? 'uses' : 'comments'}
      comments={unresolvedHere(reviewing)}
      findings={undefined}
      onTab={(tab) => setPanel(tab === 'uses' ? 'uses' : 'comments')}
    />
  );
  return (
    <>
      {panel === 'gone' && <GoneComments workspace={workspace} reviewing={reviewing} />}
      {panel === 'comments' && <DesignComments workspace={workspace} reviewing={reviewing} tabs={tabs} component />}
      {panel === 'uses' && (
        <section className="rv-comments dz-comments" aria-label="Uses">
          <div className="thread-head">
            {tabs}
            <button
              type="button"
              className="icon-btn panel-x"
              aria-label="Close the panel"
              onClick={() => setPanel('none')}
              {...tip('Close the panel')}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <Uses key={name} uses={uses} />
        </section>
      )}
      {writing.draft && <DesignComposer design={workspace.design} reviewing={reviewing} elements={elements} />}
    </>
  );
}
