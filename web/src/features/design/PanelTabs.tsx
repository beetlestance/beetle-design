/* The head of Review's right panel, on either side: Comments and Findings, the one on view
   selected. */
export type PanelTab = 'comments' | 'findings';

export function PanelTabs(props: {
  tab: PanelTab;
  comments: number;
  /** Undefined while there is no count to give; 0 is not said. */
  findings: number | undefined;
  onTab: (tab: PanelTab) => void;
}) {
  const tabs = [
    { id: 'comments', label: 'Comments', count: props.comments },
    { id: 'findings', label: 'Findings', count: props.findings },
  ] as const;
  return (
    <h2 className="pt-head">
      <span className="pt-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className="tab pt-tab"
            aria-current={props.tab === tab.id}
            onClick={() => props.tab !== tab.id && props.onTab(tab.id)}
          >
            {tab.count ? `${tab.label} ${tab.count}` : tab.label}
          </button>
        ))}
      </span>
    </h2>
  );
}
