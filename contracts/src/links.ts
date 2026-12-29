/* How a place is written: `screen` or `screen.state`, in interactions.json and flows.json. */

/** The target that goes to where you came from; no state may be called it. */
export const BACK = 'back';

const target = /^([a-z0-9][a-z0-9-]{0,39})(?:\.([a-z0-9][a-z0-9-]{0,39}))?$/;

/** A screen and, when named, its state; undefined for anything else. */
export function targetOf(written: string): { screen: string; state: string | undefined } | undefined {
  const found = target.exec(written);
  return found ? { screen: found[1] as string, state: found[2] } : undefined;
}

/** A name a motion of styles/motion.css may be used by. */
export const isMotionName = (name: string) => /^-?[A-Za-z_][\w-]{0,63}$/.test(name);

/** What a control may say was pressed (`press`, `data-press`). */
export const isPressName = (name: string) => /^[a-z0-9][a-z0-9-]{0,39}$/.test(name);
