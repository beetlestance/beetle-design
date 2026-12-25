/* The head of Review's right panel: Comments and Findings, the one on view selected. */
import type { Reviewing } from './useReviewing.js';

export function PanelTabs({ reviewing, findings }: { reviewing: Reviewing; findings: number }) {
  const tabs = [
    { id: 'comments', label: 'Comments', count: reviewing.mine.length },
    { id: 'checks', label: 'Findings', count: findings },
  ] as const;
  return (
    <h2 className="pt-head">
      <span className="pt-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className="tab pt-tab"
            aria-current={reviewing.panel === tab.id}
            onClick={() => reviewing.setPanel(tab.id)}
          >
            {tab.count > 0 ? `${tab.label} ${tab.count}` : tab.label}
          </button>
        ))}
      </span>
    </h2>
  );
}
