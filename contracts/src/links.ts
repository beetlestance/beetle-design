/* Where a press goes: `data-go="screen"`, `data-go="screen.state"` or `data-go="back"`, and the
   `start` of a flow in flows.json. */

export const BACK = 'back';

const target = /^([a-z0-9][a-z0-9-]{0,39})(?:\.([a-z0-9][a-z0-9-]{0,39}))?$/;

/** A screen and, when named, its state; undefined for anything else. */
export function targetOf(written: string): { screen: string; state: string | undefined } | undefined {
  const found = target.exec(written);
  return found ? { screen: found[1] as string, state: found[2] } : undefined;
}

/** A name a motion of styles/motion.css may be used by. */
export const isMotionName = (name: string) => /^-?[A-Za-z_][\w-]{0,63}$/.test(name);
