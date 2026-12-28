/* The head of Review's right panel, on either side: Comments and Findings; on a component, Uses
   and Comments; and Changes while either is compared with an earlier version. The one on view is
   selected. */
import { useLayoutEffect, useRef, useState } from 'react';
import { Mark } from '../../components/motion.js';
import { turnPage } from '../../components/panelPages.js';

export type PanelTab = 'uses' | 'comments' | 'findings' | 'changes';

export function PanelTabs(props: {
  tab: PanelTab;
  comments: number;
  /** Undefined while there is no count to give; "…" while checking and "–" when not checked.
      Findings say their 0, the other tabs do not. */
  findings: number | '…' | '–' | undefined;
  /** Only while comparing, which is what gives the tab. */
  changes?: number | undefined;
  /** A component is on the stage: Uses stands first, and it has no findings. */
  uses?: boolean;
  onTab: (tab: PanelTab) => void;
}) {
  const head = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => turnPage(head.current), [props.tab]);
  // While the next state is checked the last count stands, so that no tab changes its width twice.
  const [counted, setCounted] = useState(props.findings);
  if (props.findings !== '…' && props.findings !== counted) setCounted(props.findings);
  const findings = props.findings === '…' && typeof counted === 'number' ? counted : props.findings;
  const tabs: { id: PanelTab; label: string; count: number | string | undefined }[] = [
    { id: 'comments', label: 'Comments', count: props.comments },
    { id: 'findings', label: 'Findings', count: findings },
  ];
  if (props.uses) tabs.splice(0, 2, { id: 'uses', label: 'Uses', count: undefined }, ...tabs.slice(0, 1));
  if (props.changes !== undefined) tabs.push({ id: 'changes', label: 'Changes', count: props.changes });
  return (
    <h2 className="pt-head" ref={head}>
      <span className="pt-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className="tab pt-tab"
            aria-current={props.tab === tab.id}
            onClick={() => props.tab !== tab.id && props.onTab(tab.id)}
          >
            {props.tab === tab.id && <Mark id="panel-mark" line />}
            {tab.count || (tab.id === 'findings' && tab.count === 0) ? `${tab.label} ${tab.count}` : tab.label}
          </button>
        ))}
      </span>
    </h2>
  );
}
