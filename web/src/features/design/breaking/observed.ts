/* One break as the run met it, before it is grouped into findings. */
import type { Anchor, Level, Part, Rule } from '../../../../frame/protocol.js';
import type { Use } from './rounds.js';

/** A page seen to show a break at one place. */
export interface Page {
  /** Over the Demo content. */
  uses: Use[];
  from: number | undefined;
  fits: number | undefined;
}

export interface Observed {
  /** `lookKey`: the same problem on the same elements. */
  id: string;
  rule: Rule;
  level: Level;
  anchors: Anchor[];
  row: number | null;
  /** What a reader sees of the first element, on the page it was last looked at on. */
  part: Part | null;
  /** The field whose value does it, or for the design's own content the field on the broken part. */
  field: string;
  /** The value's id; `demo` for what breaks with the design's own content. */
  value: string;
  /** What the page that shows it is drawn with, over the Demo content. */
  uses: Use[];
  /** The smallest size that breaks, and the longest that fits. */
  from: number | undefined;
  fits: number | undefined;
  /** It needs other long content beside it. */
  together: boolean;
  /** Only a longer translation does it. */
  translated: boolean;
  state: string;
  places: string[];
  /** By place: the values of the first set that showed it there. */
  seenIn: Map<string, readonly Use[]>;
  /** By finding's state and place: its page there; null where none was confirmed. */
  pages: Map<string, Page | null>;
  /** The places where the Worst case content shows it too. */
  worst: string[];
  cause: string | undefined;
  fix: string | undefined;
  /** Its cause and fix were asked for. */
  explained: boolean;
}
