/* The right panel of a component or a sheet: what uses it, and its comments, as tabs. */
import { useState } from 'react';
import type { Anchor } from '../../../frame/protocol.js';
import { ApproveFoot } from '../../components/ApproveFoot.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { Message } from '../../components/Message.js';
import type { ComponentPage } from './componentSheets.js';
import { variantSaid, type ComponentIndex, type ComponentUses, type Kind } from './componentUses.js';
import { DesignComments } from './DesignComments.js';
import { DesignComposer } from './DesignComposer.js';
import { GoneComments } from './GoneComments.js';
import { titleOf } from './model.js';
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

/** Every kind, those not drawn too; one kind needs no row of its own, and while comparing the
    screens are listed whatever the kind. */
function Uses({ uses, byScreen = false }: { uses: ComponentUses; byScreen?: boolean }) {
  if (uses.screens.length === 0)
    return (
      <Message small>
        <p>No screen uses it.</p>
      </Message>
    );
  if (!byScreen && uses.kinds.length > 1) return uses.kinds.map((kind) => <KindRow key={kind.variant} kind={kind} />);
  return (
    <div className="ins-group ins-used is-flat">
      <ScreenLinks on={uses.screens} />
    </div>
  );
}

/** One component of a sheet, folding open to its kinds and screens. */
function Member(props: { name: string; uses: ComponentUses; open: boolean; byScreen: boolean }) {
  const { name, uses, open: named, byScreen } = props;
  const [open, setOpen] = useState(named);
  return (
    <div className="ins-group ins-used cp-member">
      <button type="button" className="ins-line" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="down" />
        <span>{titleOf(name)}</span>
        <span className="ins-raw">
          {uses.total}
          <span className="sr-only">{uses.total === 1 ? ' use' : ' uses'}</span>
        </span>
      </button>
      {open && <Uses uses={uses} byScreen={byScreen} />}
    </div>
  );
}

/** A sheet lists each of its components, the one the link names open. */
function PageUses(props: { page: ComponentPage; name: string; index: ComponentIndex; byScreen: boolean }) {
  const { page, name, index, byScreen } = props;
  const uses = index.get(name);
  if (!page.sheet) return uses && <Uses key={name} uses={uses} byScreen={byScreen} />;
  return page.names.map((member) => {
    const found = index.get(member);
    // Made anew when the link comes to name it, so that it opens.
    const open = member === name;
    return found && <Member key={`${member} ${open}`} {...{ name: member, uses: found, open, byScreen }} />;
  });
}

export function ComponentPanel(props: {
  workspace: ReadyWorkspace;
  page: ComponentPage;
  name: string;
  index: ComponentIndex;
  reviewing: Reviewing;
  elements: Anchor[];
  /** While comparing. */
  byScreen?: boolean;
}) {
  const { workspace, page, name, index, reviewing, elements } = props;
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
      {panel === 'comments' && (
        <DesignComments
          workspace={workspace}
          reviewing={reviewing}
          tabs={tabs}
          component={page.sheet ? 'sheet' : true}
        />
      )}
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
          <PageUses {...{ page, name, index }} byScreen={props.byScreen ?? false} />
          <ApproveFoot />
        </section>
      )}
      {writing.draft && <DesignComposer design={workspace.design} reviewing={reviewing} elements={elements} />}
    </>
  );
}
