/* Where the reader has scrolled the parts of a page, kept over a drawing that only lays something
   over it: a menu opened from a conversation leaves the conversation where it was. An element is
   found again by its nearest `data-id` and the way down from that. Plain DOM. */

interface Kept {
  id: string | null;
  /** Which of the elements with that id. */
  nth: number;
  /** From the element with the id, the place among the children, step by step. */
  way: number[];
  left: number;
  top: number;
}

const withId = (id: string | null): Element[] =>
  id === null ? [document.body] : [...document.querySelectorAll(`[data-id="${CSS.escape(id)}"]`)];

function placeOf(el: Element): Pick<Kept, 'id' | 'nth' | 'way'> {
  const way: number[] = [];
  let at = el;
  while (!at.hasAttribute('data-id') && at.parentElement && at !== document.body) {
    way.unshift([...at.parentElement.children].indexOf(at));
    at = at.parentElement;
  }
  const id = at === document.body ? null : at.getAttribute('data-id');
  return { id, nth: withId(id).indexOf(at), way };
}

/** Notes what is scrolled now; the answer puts it back on the page drawn since. */
export function keepScrolled(): () => void {
  const kept: Kept[] = [];
  for (const el of document.body.querySelectorAll('*'))
    if (el.scrollTop !== 0 || el.scrollLeft !== 0)
      kept.push({ ...placeOf(el), left: el.scrollLeft, top: el.scrollTop });
  return () => {
    for (const { id, nth, way, left, top } of kept) {
      const found = way.reduce<Element | undefined>((at, n) => at?.children[n], withId(id)[nth]);
      found?.scrollTo({ left, top, behavior: 'instant' });
    }
  };
}
