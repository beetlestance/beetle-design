/* What comment export reads from a revision's manifest: the review's case order and, for each
   shot, its case and its skin and viewport labels. The manifest passed its schema check at seal;
   it is still read defensively, so a field it lacks is a missing label, never a crash. */

export interface ShotPlace {
  case: string;
  skin: string | null;
  viewport: string | null;
}

export interface ExportPlaces {
  /** Case ids in section order (sections as they first appear), then manifest order: Review's
      Section order. */
  caseOrder: string[];
  shots: ReadonlyMap<string, ShotPlace>;
}

type Entry = Record<string, unknown>;

const entries = (value: unknown): Entry[] =>
  Array.isArray(value) ? value.filter((v): v is Entry => typeof v === 'object' && v !== null) : [];

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

function labels(value: unknown): Map<string, string> {
  const out = new Map<string, string>();
  for (const entry of entries(value)) {
    const id = text(entry.id);
    const label = text(entry.label);
    if (id !== undefined && label) out.set(id, label);
  }
  return out;
}

function caseOrderOf(cases: Entry[]): string[] {
  const sections: string[] = [];
  const listed = cases.flatMap((entry, index) => {
    const id = text(entry.id);
    if (id === undefined) return [];
    const section = text(entry.section) ?? '';
    if (!sections.includes(section)) sections.push(section);
    return [{ id, index, section: sections.indexOf(section) }];
  });
  return listed.sort((a, b) => a.section - b.section || a.index - b.index).map((c) => c.id);
}

export function exportPlaces(manifest: unknown): ExportPlaces {
  const root = (typeof manifest === 'object' && manifest !== null ? manifest : {}) as Entry;
  const skins = labels(root.skins);
  const viewports = labels(root.viewports);
  const shots = new Map<string, ShotPlace>();
  for (const shot of entries(root.shots)) {
    const id = text(shot.id);
    const caseId = text(shot.case);
    if (id === undefined || caseId === undefined) continue;
    shots.set(id, {
      case: caseId,
      skin: skins.get(text(shot.skin) ?? '') ?? null,
      viewport: viewports.get(text(shot.viewport) ?? '') ?? null,
    });
  }
  return { caseOrder: caseOrderOf(entries(root.cases)), shots };
}
