/* A card's quiet menu: when its version arrived, for touch, and Remove. */
import { usePopup } from '../../components/usePopup.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';

interface Props {
  name: string;
  meta: string;
  onRemove: (opener: HTMLElement) => void;
}

export function CardMenu({ name, meta, onRemove }: Props) {
  const { open, setOpen, button, menu, close, onKeyDown } = usePopup();
  const remove = () => {
    close();
    if (button.current) onRemove(button.current);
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
          <button type="button" role="menuitem" onClick={remove}>
            <Icon name="trash" />
            Remove
          </button>
        </div>
      )}
    </div>
  );
}
