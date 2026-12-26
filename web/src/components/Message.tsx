/* The one message: what a page or panel says when it has nothing else to show (empty, loading,
   not found, refused, not answering). A drawing or the mark, a title, a line and one or two
   buttons, all on one axis, in the middle of the space there is. In a panel or a cell it takes its
   small form, without a drawing. Styles: styles/message.css. */
import type { ReactNode } from 'react';
import { Art, type Drawing } from './Art.js';
import { PanesMark } from './PanesMark.js';

export interface MessageProps {
  /** A drawing, or the app's mark. */
  art?: Drawing | 'mark' | undefined;
  title?: ReactNode;
  /** The title's level: 1 where the message is the page. */
  level?: 1 | 2 | undefined;
  /** Under the title, as paragraphs. */
  children?: ReactNode;
  actions?: ReactNode;
  small?: boolean | undefined;
  /** A bar that moves under the words: something is opening, and how long it takes is not known. */
  going?: boolean | undefined;
  /** `alert` for what went wrong, `status` for what is going on. */
  role?: 'alert' | 'status' | undefined;
  className?: string | undefined;
}

export function Message(props: MessageProps) {
  const { art, title, level = 2, children, actions, small, role, going, className } = props;
  const Title = level === 1 ? 'h1' : 'h2';
  const classes = ['msg', small && 'is-small', className].filter(Boolean).join(' ');
  return (
    <div className={classes} role={role}>
      {art && !small && (art === 'mark' ? <PanesMark size={44} /> : <Art name={art} />)}
      {title && <Title>{title}</Title>}
      {children}
      {going && <progress className="msg-going" />}
      {actions && <div className="msg-acts">{actions}</div>}
    </div>
  );
}
