/* How one element of a screen is named, and how `data-when` names states. */

/** A `data-id`, or, for an element a component draws, its use's `data-id` (and those of the uses
    around that one) before its own: `m1/title`, `panel/menu/row`. */
export const addressPattern = /^[A-Za-z0-9_-]{1,32}(\/[A-Za-z0-9_-]{1,32}){0,8}$/;

/** `data-when="state:loading failed"` as ['loading', 'failed']; undefined for another condition. */
export const statesNamed = (condition: string): string[] | undefined =>
  condition.startsWith('state:') ? condition.slice('state:'.length).split(/\s+/).filter(Boolean) : undefined;
