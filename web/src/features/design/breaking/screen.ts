/* One screen's content: its Demo fixture, the fields it shows and the state that shows each. */
import { contentFields, type ContentField } from '@beetle-design/contracts';
import type { Design, ScreenDef, StateDef } from '../model.js';
import { boundOn } from './bound.js';
import type { Content } from './fixture.js';

export interface ScreenContent extends Content {
  /** By field name. */
  states: ReadonlyMap<string, StateDef>;
}

/** `profile` is the one whose fixture is the Demo content. */
export function screenContent(design: Design, screen: ScreenDef, profile: string): ScreenContent {
  const fixture = design.fixtures[profile] ?? {};
  const all = new Map<string, ContentField>(contentFields(design.schema, fixture).map((f) => [f.name, f]));
  const states = new Map<string, StateDef>();
  for (const { key, list, state } of boundOn(design, screen)) {
    const name = list !== null && all.has(`${list}.${key}`) ? `${list}.${key}` : key;
    if (all.has(name) && !states.has(name)) states.set(name, state);
  }
  return { fixture, states, fields: [...all.values()].filter((f) => states.has(f.name)) };
}
