/* The one message: what a page or panel says when it has nothing else to show (empty, loading,
   not found, refused, not answering). A drawing or the mark, a title, a line and one or two
   buttons, all on one axis. It takes the room its place has left and stands in the middle of it by
   itself: no use positions it. In a panel or a cell it takes its small form, without a drawing. A hint
   under what is listed is a line of the list, not a message. Styles: styles/message.css. */
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { Art, type Drawing } from './Art.js';
import { PanesMark } from './PanesMark.js';

export interface MessageProps {
  /** A drawing, the app's mark, or a mark of the screen's own (a person's). */
  art?: Drawing | 'mark' | ReactElement | undefined;
  title?: ReactNode;
  /** The title's level: 1 where the message is the page. */
  level?: 1 | 2 | undefined;
  /** Under the title, as paragraphs. */
  children?: ReactNode;
  actions?: ReactNode;
  small?: boolean | undefined;
  /** `alert` for what went wrong, `status` for what is going on. */
  role?: 'alert' | 'status' | undefined;
  /** What is being opened, named for the thin moving bar under the line. */
  going?: string | undefined;
  className?: string | undefined;
}

function Mark({ art }: { art: NonNullable<MessageProps['art']> }) {
  if (isValidElement(art)) return art;
  return art === 'mark' ? <PanesMark size={44} /> : <Art name={art} />;
}

export function Message(props: MessageProps) {
  const { art, title, level = 2, children, actions, small, role, going, className } = props;
  const Title = level === 1 ? 'h1' : 'h2';
  const classes = ['msg', small && 'is-small', className].filter(Boolean).join(' ');
  return (
    <div className={classes} role={role}>
      {art && !small && <Mark art={art} />}
      {title && <Title>{title}</Title>}
      {children}
      {going && (
        <span className="msg-going" role="progressbar" aria-label={going}>
          <span />
        </span>
      )}
      {actions && <div className="msg-acts">{actions}</div>}
    </div>
  );
}
