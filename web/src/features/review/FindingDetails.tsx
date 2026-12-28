/* One finding's details, as the case popover lists them and a drawn box opens them: impact, rule,
   message, whether it is outlined on the screenshot (or why not), its selector with a copy
   button, and its HTML, folded. */
import { useEffect, useState } from 'react';
import { Chip, type Tone } from '../checks/Chip.js';
import type { Finding, ReviewModel } from './model.js';
import { labelOf } from './selection.js';

const TONES: Record<Finding['impact'], Tone> = { critical: 'fail', serious: 'fail', moderate: 'warn', minor: 'mute' };
/** The word for each impact, the same as Checks uses. */
const WORDS: Record<Finding['impact'], string> = {
  critical: 'Error',
  serious: 'Error',
  moderate: 'Warning',
  minor: 'Warning',
};

/** Copies the selector; the button says so for two seconds, or that the browser refused. */
export function CopySelector({ selector }: { selector: string }) {
  const [said, setSaid] = useState<string>();
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(undefined), 2000);
    return () => clearTimeout(timer);
  }, [said]);
  const copy = () =>
    (navigator.clipboard?.writeText(selector) ?? Promise.reject(new Error('no clipboard'))).then(
      () => setSaid('Copied'),
      () => setSaid('Could not copy'),
    );
  return (
    <button type="button" className="btn ghost fd-copy" onClick={copy} aria-live="polite">
      {said ?? 'Copy selector'}
    </button>
  );
}

/** Where the finding is on the screenshot: outlined, or not measured with the reason. With
    `onShow`, pressing it draws the box on its screenshot. */
function Measured(props: { finding: Finding; current: boolean; onShow: (() => void) | undefined }) {
  const { finding, current, onShow } = props;
  if (finding.box && onShow)
    return (
      <button type="button" className="fd-boxed fd-show" aria-pressed={current} onClick={onShow}>
        <span className="fd-square" aria-hidden="true" />
        Outlined on the screenshot
      </button>
    );
  if (finding.box)
    return (
      <p className="fd-boxed">
        <span className="fd-square" aria-hidden="true" />
        Outlined on the screenshot
      </p>
    );
  return (
    <p className="fd-unmeasured">
      <b>Not measured on the screenshot.</b> {finding.unmeasured ?? 'The finding has no box.'}
    </p>
  );
}

function FindingHead(props: {
  model: ReviewModel;
  finding: Finding;
  where: boolean;
  onClose: (() => void) | undefined;
}) {
  const { model, finding, where, onClose } = props;
  const shot = where ? model.shotById(finding.shot) : undefined;
  const place = shot && [labelOf(model.skins, shot.skin), labelOf(model.viewports, shot.viewport), shot.variant];
  return (
    <div className="fd-top">
      <Chip tone={TONES[finding.impact]}>{WORDS[finding.impact]}</Chip>
      <code className="fd-rule">{finding.rule}</code>
      {place && <span className="dim">{place.filter(Boolean).join(' · ')}</span>}
      {onClose && (
        <button type="button" className="icon-btn fd-close" onClick={onClose} aria-label="Close (Escape)">
          ×
        </button>
      )}
    </div>
  );
}

/** `where` names the shot (skin and viewport) in a list of the case's findings; a box's own
    details leave it out, as the box sits on that shot. */
export function FindingDetails(props: {
  model: ReviewModel;
  finding: Finding;
  where?: boolean;
  current?: boolean;
  onClose?: (() => void) | undefined;
  onShow?: (() => void) | undefined;
}) {
  const { model, finding, where = true, current = false, onClose, onShow } = props;
  return (
    <div className={`fd ${current ? 'is-current' : ''}`}>
      <FindingHead model={model} finding={finding} where={where} onClose={onClose} />
      <p className="fd-msg">{finding.message}</p>
      <Measured finding={finding} current={current} onShow={onShow} />
      {finding.selector && (
        <div className="fd-where">
          <code>{finding.selector}</code>
          <CopySelector selector={finding.selector} />
        </div>
      )}
      {finding.snippet && (
        <details className="fd-snippet" open={!where || undefined}>
          <summary>HTML</summary>
          <pre>{finding.snippet}</pre>
        </details>
      )}
    </div>
  );
}
