/* Coverage's element operations only. No layout, scripts or resource loading.
   Unknown selectors, unsupported browser behavior and budget exhaustion send
   the job back to the browser. Text nodes cannot contain opening targets. */
import { Parser, defaultTreeAdapter, html, type DefaultTreeAdapterMap } from 'parse5';
import { LEFT_BEHIND } from '../../../frame/format-values.js';
import { inertMarkup } from './markup.js';

type Child = DefaultTreeAdapterMap['childNode'];
class Budget {
  nodes = 0;
  attributes = 0;
  reserve(count: number) {
    this.attributes += count;
    if (this.attributes > 250000) throw new Error('Large attribute set');
  }
  // Include hidden branches and unused slots. Only a negative answer
  // skips the visibility-aware scan. Form values can be browser-normalized.
  candidate = false;
  read(text: string) {
    this.candidate ||= LEFT_BEHIND.test(text);
  }

  allocate() {
    if (++this.nodes > 60000) throw new Error('Large expansion');
  }
}
const skip = () => undefined;
const style = { setProperty: skip };
class Branch {
  parentElement: Branch | null = null;
  children: Branch[] = [];
  content?: Branch;
  attrs = new Map<string, string>();
  constructor(
    readonly localName: string,
    private readonly budget: Budget,
    private readonly foreign = false,
  ) {
    budget.allocate();
    if (localName === 'input' || localName === 'textarea' || foreign) budget.candidate = true;
  }
  get id() {
    return this.getAttribute('id') ?? '';
  }
  get firstElementChild(): Branch | null {
    return this.children[0] ?? null;
  }
  get childNodes() {
    return this.children;
  }
  get style() {
    return style;
  }
  set hidden(_on: boolean) {
    void _on;
  }
  set value(_value: string) {
    if (this.localName === 'input' && this.getAttribute('type')?.toLowerCase() === 'file')
      throw new Error('File input');
  }
  set textContent(text: string) {
    this.budget.read(text);
    this.replaceChildren();
  }
  private key(name: string) {
    return this.foreign ? name : name.replace(/[A-Z]/g, (c) => c.toLowerCase());
  }
  getAttributeNames() {
    return [...this.attrs.keys()];
  }
  getAttribute(name: string) {
    return this.attrs.get(this.key(name)) ?? null;
  }
  hasAttribute(name: string) {
    return this.attrs.has(this.key(name));
  }
  removeAttribute(name: string) {
    this.attrs.delete(this.key(name));
  }
  setAttribute(name: string, value: string) {
    if (!/^[a-z_][\w.-]*$/i.test(name)) throw new Error('Browser attribute');
    this.budget.reserve(1);
    this.budget.read(value);
    this.attrs.set(this.key(name), value);
  }
  contains(other: Branch) {
    for (let at: Branch | null = other; at; at = at.parentElement) if (at === this) return true;
    return false;
  }
  remove() {
    if (!this.parentElement) return;
    const siblings = this.parentElement.children;
    siblings.splice(siblings.indexOf(this), 1);
    this.parentElement = null;
  }
  append(node: Branch) {
    node.remove();
    node.parentElement = this;
    this.children.push(node);
  }
  replaceChildren() {
    for (const el of this.children) el.parentElement = null;
    this.children = [];
  }
  replaceWith(...nodes: Branch[]) {
    const parent = this.parentElement;
    if (!parent) return;
    for (const node of nodes) node.remove();
    parent.children.splice(parent.children.indexOf(this), 1, ...nodes);
    this.parentElement = null;
    for (const node of nodes) node.parentElement = parent;
  }
  cloneNode(deep: boolean): Branch {
    const copy = new Branch(this.localName, this.budget, this.foreign);
    this.budget.reserve(this.attrs.size);
    copy.attrs = new Map(this.attrs);
    if (deep) {
      for (const child of this.children) copy.append(child.cloneNode(true));
      if (this.content) copy.content = this.content.cloneNode(true);
    }
    return copy;
  }
  querySelector(selector: string) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  querySelectorAll(selector: string) {
    const matches = selector.split(',').map((part) => {
      const name = part.trim();
      if (name === '*') return () => true;
      if (/^\[[\w-]+\]$/.test(name)) return (el: Branch) => el.hasAttribute(name.slice(1, -1));
      if (/^[\w-]+$/.test(name)) return (el: Branch) => el.localName === name;
      throw new Error('Browser selector');
    });
    const out: Branch[] = [];
    const visit = (parent: Branch) => {
      for (const el of parent.children) {
        if (matches.some((match) => match(el))) out.push(el);
        visit(el);
      }
    };
    visit(this);
    return out;
  }
}

function assemble(root: Branch, nodes: Child[], budget: Budget, depth = 0) {
  if (depth > 192) throw new Error('Deep markup');
  for (const node of nodes) {
    if ('value' in node) budget.read(node.value);
    if (!('tagName' in node)) continue;
    const el = new Branch(node.tagName, budget, node.namespaceURI !== html.NS.HTML);
    budget.reserve(node.attrs.length);
    for (const a of node.attrs) {
      budget.read(a.value);
      el.attrs.set(a.prefix ? a.prefix + ':' + a.name : a.name, a.value);
    }
    root.append(el);
    if ('content' in node) {
      el.content = new Branch('fragment', budget);
      assemble(el.content, (node as DefaultTreeAdapterMap['template']).content.childNodes, budget, depth + 1);
    } else assemble(el, node.childNodes, budget, depth + 1);
  }
}

export function reader() {
  const budget = new Budget();
  const templates = new Map<string, Element>();
  function parse(source: string) {
    const text = inertMarkup(source);
    const body = defaultTreeAdapter.createElement('body', html.NS.HTML, []);
    const parser = Parser.getFragmentParser<DefaultTreeAdapterMap>(body, { scriptingEnabled: false });
    defaultTreeAdapter.setDocumentMode(parser.document, html.DOCUMENT_MODE.QUIRKS);
    for (let i = 0; i <= text.length; i += 8192) {
      const end = i + 8192 >= text.length;
      parser.tokenizer.write(text.slice(i, i + 8192), end);
      if (end) break;
    }
    const root = new Branch('body', budget);
    assemble(root, parser.getFragment().childNodes, budget);
    // Only the shared expansion, binding and address readers receive this facade.
    return root as unknown as Element;
  }
  function component(source: string) {
    const found = templates.get(source) ?? parse(source);
    templates.set(source, found);
    return found;
  }
  return { parse, component, budget };
}
