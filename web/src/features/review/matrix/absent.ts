/* The design's states that no case implements, as rows of Matrix: a case without screenshots, in
   its screen's section, that every count leaves out. */
import type { Pairing } from '../../sides/pairing.js';
import type { Case, ReviewModel } from '../model.js';
import { matchesSearch, problemsOnly, type MatrixFilters } from './filters.js';

/** One stand-in case per state, its id `screen/state`, after the cases of its screen's section. */
export function absentCases(pairing: Pairing | undefined): Case[] {
  return (pairing?.groups ?? []).flatMap((group) => {
    const section = group.units.find((u) => u.item)?.item?.section ?? group.title;
    return group.units
      .filter((unit) => !unit.item)
      .map((unit): Case => {
        return { id: unit.key, section, title: unit.name, status: 'not-written', expectedViewports: [] };
      });
  });
}

/** Those the filters show: a review status, a problem or a change is only ever a case's. */
export function absentShown(absent: Case[], f: MatrixFilters): Case[] {
  if (problemsOnly(f) || f.reviews.length > 0 || f.changed) return [];
  return absent.filter((c) => matchesSearch(c, f.q) && (f.sections.length === 0 || f.sections.includes(c.section)));
}

export function withAbsent(model: ReviewModel, absent: Case[]): ReviewModel {
  if (absent.length === 0) return model;
  const byId = new Map(absent.map((c) => [c.id, c]));
  return { ...model, absent: new Set(byId.keys()), caseById: (id) => byId.get(id) ?? model.caseById(id) };
}
