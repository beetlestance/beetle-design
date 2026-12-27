import type { ReviewModel } from '../model.js';
import { labelOf } from '../selection.js';
import { FILTER_LABEL, type MatrixFilters } from './filters.js';
import { Message } from '../../../components/Message.js';
import { StageNote } from '../Stage.js';

/** The chosen filters in a few words: "Problems only, Approved and Dark". */
export function filterWords(model: ReviewModel, f: MatrixFilters): string {
  const words = [
    ...(f.show === 'problems' && f.problems.length === 0 ? ['Problems only'] : []),
    ...f.problems.map((p) => FILTER_LABEL[p]),
    ...f.reviews.map((r) => FILTER_LABEL[r]),
    ...f.skins.map((id) => labelOf(model.skins, id)),
    ...f.viewports.map((id) => labelOf(model.viewports, id)),
    ...f.sections,
  ];
  const last = words.pop();
  return words.length ? `${words.join(', ')} and ${last ?? ''}` : (last ?? '');
}

/** No case matches the filters: in the middle of the grid's area, with Clear filters. */
export function NoMatch(props: { model: ReviewModel; surround: string; filters: MatrixFilters; onClear: () => void }) {
  const { model, filters } = props;
  const q = filters.q.trim();
  const n = model.cases.length;
  const states = `${n} ${n === 1 ? 'state' : 'states'}`;
  const words = filterWords(model, filters);
  let why = '';
  if (q) why = `Nothing in ${states} contains “${q}”.`;
  else if (words) why = `Nothing in ${states} matches ${words}.`;
  return (
    <div className="mx-empty">
      <StageNote surround={props.surround}>
        <Message
          art="nomatch"
          title="No state matches these filters."
          actions={
            <button type="button" className="btn" onClick={props.onClear}>
              Clear filters
            </button>
          }
        >
          {why && <p>{why}</p>}
        </Message>
      </StageNote>
    </div>
  );
}
