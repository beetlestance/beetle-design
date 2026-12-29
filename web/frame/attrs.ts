import { ATTR_PREFIX, MARK_PREFIX, VARS_ATTR } from '@beetle-design/contracts/attributes';
/* An element's attributes as plain values. Reading `el.attributes` makes the browser keep an object
   for each of them as long as the element lives, which for a page of thumbnails is most of its
   memory; reading them by name does not. */
export interface Written {
  name: string;
  value: string;
}

export const attributesOf = (el: Element): Written[] =>
  el.getAttributeNames().map((name) => ({ name, value: el.getAttribute(name) ?? '' }));

export const binds = (name: string) =>
  name === 'data-text' ||
  name === 'data-v' ||
  name === 'data-when' ||
  name === VARS_ATTR ||
  name.startsWith(ATTR_PREFIX) ||
  name.startsWith(MARK_PREFIX) ||
  name.startsWith('data-bind-');
