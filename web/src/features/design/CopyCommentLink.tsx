/* A comment's Copy link: a link to it in the version on view. That it was copied is said above the
   bottom bar; where the clipboard refuses, the link is offered at the top right to copy by hand. */
import { screenUnder } from './model.js';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { copyText } from '../../app/files.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { LinkField } from '../../components/LinkField.js';
import { StatusDot } from '../../components/StatusDot.js';
import { LINK_COPIED } from '../review/commentLink.js';
import { commentRoute } from './commentRoute.js';
import type { Placed } from './places.js';
import type { ReadyWorkspace } from './workspace.js';

/** How long the sentence stays when the button keeps the focus. */
const SAID_MS = 4000;

interface Props {
  workspace: ReadyWorkspace;
  placed: Placed;
  /** Its pin's number; none for a comment with no pin. */
  n?: number;
}

export function CopyCommentLink({ workspace, placed: { comment: c, spot, lacks }, n }: Props) {
  const [search] = useSearchParams();
  const [copied, setCopied] = useState(false);
  const [refused, setRefused] = useState<string>();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!copied) return undefined;
    const soon = setTimeout(() => setCopied(false), SAID_MS);
    return () => clearTimeout(soon);
  }, [copied]);
  const copy = () => {
    const at = {
      comment: c.id,
      state: lacks ? undefined : spot.state,
      panel: lacks === 'screen' ? 'gone' : 'comments',
    };
    const screen = lacks === 'screen' ? screenUnder(workspace.design).id : spot.screen;
    const link = window.location.origin + commentRoute(workspace, search, { comment: c, screen }, at);
    void copyText(link).then((ok) => {
      setCopied(ok);
      setRefused(ok ? undefined : link);
    });
  };
  const close = () => {
    setRefused(undefined);
    button.current?.focus();
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        className="icon-btn cm-copy"
        aria-label={n === undefined ? 'Copy link to comment' : `Copy link to comment ${n}`}
        {...tip(copied ? LINK_COPIED : 'Copy link')}
        onClick={copy}
        onBlur={() => setCopied(false)}
      >
        <Icon name={copied ? 'approve' : 'link'} />
      </button>
      <span className="sr-only" role="status">
        {copied ? LINK_COPIED : ''}
      </span>
      {copied &&
        createPortal(
          <div className="rv-saved" aria-hidden="true">
            <p className="saved-ok">
              <StatusDot tone="info" />
              {LINK_COPIED}
            </p>
          </div>,
          document.body,
        )}
      {refused !== undefined &&
        createPortal(
          <div className="link-refused">
            <LinkField label="Copy this link:" link={refused} onClose={close} />
          </div>,
          document.body,
        )}
    </>
  );
}
