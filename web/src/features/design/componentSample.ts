/* A component's sample (docs/system/design-structure.md#samples) as its page draws it: the first use
   as written, then each option of the component once, a further use of the sample standing for the
   options it names. Its content is the sample's own JSON and nothing of the screens'. */
import { isDataPath } from '@beetle-design/contracts/data-path';
import { propsOf, rulesFor, variantOf, type Context, type Kind, type Rules, type Sample } from './componentUses.js';
import { parseMarkup } from './markup.js';
import type { Design } from './model.js';

/** The name a component's sample content is read under; no key of a design starts so. */
const under = (name: string) => `bds-${name}`;
export const SAMPLE_KEYS = /\bbds-[a-z0-9-]+\./g;

/** Properties that say what a use holds rather than how it looks. */
const HOLDS = new Set(['press', 'label', 'title', 'placeholder', 'name', 'value', 'aria-label', 'hidden', 'type']);

function contentIn(data: string | undefined): unknown {
  try {
    const value = JSON.parse(data ?? '{}') as unknown;
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

/** What the samples of these components read, and its schema, to lay beside the design's own. */
export function sampleContent(design: Design, names: readonly string[]) {
  const sampled = names.filter((name) => Object.hasOwn(design.samples, name));
  return {
    fixture: Object.fromEntries(sampled.map((name) => [under(name), contentIn(design.samples[name]?.data)])),
    schema: Object.fromEntries(sampled.map((name) => [under(name), design.schema])),
  };
}

type Option = [prop: string, value: string];

/** Each value the styles select a property by, or the property alone where they select its presence. */
function selectedOptions(rules: Rules, name: string): Option[] {
  return [...(rules.selected.get(name) ?? [])].flatMap(([prop, { values }]) =>
    values.size > 0 ? [...values].map((value): Option => [prop, value]) : [[prop, 'true'] as Option],
  );
}

/** Every option of a component: what its styles select, its template shows and its `data-kind` names. */
function optionsOf(rules: Rules, name: string): Option[] {
  const alone = (props: Iterable<string>) => [...props].map((prop): Option => [prop, 'true']);
  const all = [
    ...[...(rules.kinds.get(name) ?? [])].map((kind): Option => ['kind', kind]),
    ...selectedOptions(rules, name),
    ...alone(rules.shown.get(name) ?? []),
    ...alone(rules.states.get(name)?.keys() ?? []),
  ];
  return all.filter(([prop]) => !HOLDS.has(prop));
}

/** A use of the sample, to draw as a use of a screen is drawn. */
function sampleUse(name: string, use: Element, props: Map<string, string>): Sample {
  const data = use.getAttribute('data');
  const chain = [under(name)];
  const at: Context = {
    screen: '',
    chain,
    list: null,
    times: 1,
    address: null,
    props: new Map(),
    given: new Map(),
    depth: 0,
  };
  const own = data !== null && isDataPath(data) ? [...chain, data] : chain;
  return { screen: '', address: null, use, at, props: [...props], chain: own };
}

interface Written {
  variant: string;
  sample: Sample;
  props: Map<string, string>;
}

/** The sample's own uses; a bare one where it only has content. */
function writtenUses(rules: Rules, name: string, markup: string | undefined): Written[] {
  const found = [...parseMarkup(markup ?? '').children].filter((el) => el.localName === `ui-${name}`);
  const uses = found.length > 0 ? found : [...parseMarkup(`<ui-${name}></ui-${name}>`).children];
  return uses.map((use) => {
    const props = propsOf(use, new Map());
    return { variant: variantOf(rules, name, props), sample: sampleUse(name, use, props), props };
  });
}

const kindOf = ({ variant, sample }: Pick<Written, 'variant' | 'sample'>): Kind => ({
  variant,
  uses: 0,
  on: new Map(),
  samples: [sample],
});

/** The kinds a component with a sample is drawn in; undefined for one without. */
export function sampleKinds(design: Design, name: string): Kind[] | undefined {
  const written = Object.hasOwn(design.samples, name) ? design.samples[name] : undefined;
  if (!written) return undefined;
  const rules = rulesFor(design);
  const [plain, ...further] = writtenUses(rules, name, written.markup) as [Written, ...Written[]];
  const saidBy = (variant: string) => variant.split(', ').filter(Boolean);
  const named = new Set([plain, ...further].flatMap((use) => saidBy(use.variant)));
  const out = [kindOf(plain)];
  const rest = new Set(further);
  const seen = new Set([plain.variant]);
  for (const [prop, value] of optionsOf(rules, name)) {
    const said = variantOf(rules, name, new Map([[prop, value]]));
    if (said === '') continue;
    const own = further.find((use) => rest.has(use) && saidBy(use.variant).includes(said));
    if (own) {
      rest.delete(own);
      seen.add(own.variant);
      out.push(kindOf(own));
    }
    if (named.has(said)) continue;
    const props = new Map([...plain.props, [prop, value]]);
    const variant = variantOf(rules, name, props);
    if (variant === '' || seen.has(variant)) continue;
    seen.add(variant);
    out.push(kindOf({ variant, sample: sampleUse(name, plain.sample.use, props) }));
  }
  return [...out, ...[...rest].map(kindOf)];
}
