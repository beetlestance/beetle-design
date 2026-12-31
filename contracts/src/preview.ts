/* What a handoff's preview.html draws from: the web build makes the page with a place for this, and the
   backend writes it in for one version. */
import type { Interactions } from './interactions.js';
import type { TokenSets } from './tokens-css.js';

interface Named {
  id: string;
  label: string;
}

export interface PreviewScreen {
  id: string;
  title: string;
  status: 'approved' | 'changed' | 'later' | 'changes' | 'fixed' | 'undecided';
  /** Why it is not approved here; empty when it is. */
  note: string;
  profiles: string[];
  /** `open` is the data-id the state opens; null for none. */
  states: { id: string; open: string | null }[];
  /** Its first state says nothing of its own. */
  plain?: boolean;
}

export interface PreviewData {
  name: string;
  version: string;
  skins: Named[];
  viewports: (Named & { width: number; height: number })[];
  profiles: Named[];
  screens: PreviewScreen[];
  /** Where each press leads. */
  interactions: Interactions;
  /** The motion a screen arrives with where an interaction names none. */
  move?: string;
  /** The version's own files, by name. */
  html: Record<string, string>;
  components: Record<string, string>;
  fixtures: Record<string, Record<string, unknown>>;
  /** By screen kept as a folder, then state: its own page in `markup`, and the layers of its content
      by profile. */
  pages?: Record<string, Record<string, { html: number; content: Record<string, string[]> }>>;
  markup?: string[];
  layers?: Record<string, unknown>;
  /** The files of the screens as they were saved, by path: only where a press lays a state over another
      does a page have to be put together here. */
  files?: Record<string, string>;
  tokens: TokenSets;
  css: string;
  schema: Record<string, unknown>;
}

/** Where the page holds its title and its data. */
export const previewSlots = { title: '<!--bd:title-->', data: '<!--bd:data-->' } as const;
