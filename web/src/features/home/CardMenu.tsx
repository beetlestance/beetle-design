/* A card's quiet menu: when its version arrived, for touch, then moving and removing it. */
import { usePopup } from '../../components/usePopup.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';

export type CardAction = ((opener: HTMLElement) => void) | undefined;

interface Props {
  name: string;
  meta: string;
  onMove: CardAction;
  onRemove: CardAction;
}

export function CardMenu({ name, meta, onMove, onRemove }: Props) {
  const { open, setOpen, button, menu, close, onKeyDown } = usePopup();
  const act = (action: CardAction) => () => {
    close();
    if (button.current) action?.(button.current);
  };
  return (
    <div className="home-more">
      <button
        ref={button}
        type="button"
        className="icon-btn home-morebtn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`More for ${name}`}
        {...(!open && tip('More'))}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown') return;
          event.preventDefault();
          setOpen(true);
        }}
      >
        <Icon name="more" />
      </button>
      {open && (
        <div
          ref={menu}
          className="more-menu home-menu"
          role="menu"
          aria-label={name}
          tabIndex={-1}
          onKeyDown={onKeyDown}
        >
          <p className="home-menu-head">{meta}</p>
          {onMove && (
            <button type="button" role="menuitem" onClick={act(onMove)}>
              Move to another organisation
            </button>
          )}
          {onRemove && (
            <button type="button" role="menuitem" onClick={act(onRemove)}>
              <Icon name="trash" />
              Remove
            </button>
          )}
        </div>
      )}
    </div>
  );
}
