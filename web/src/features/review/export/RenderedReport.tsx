/* The report as a pull request shows it, parsed back from the report's own Markdown so the preview
   and what is copied cannot differ. A tiny reader for the few forms the report uses (headings,
   list items, notes, quotes; escapes, code spans, bold, links). It builds React elements and never
   sets HTML. */
import type { ReactNode } from 'react';

type Inline = string | { code: string } | { strong: Inline[] } | { link: string; text: string };

interface Item {
  head: string;
  notes: string[];
  quote: string[];
}

type Block = { kind: 'h2' | 'h3' | 'p'; text: string } | { kind: 'list'; items: Item[] };

const LINK = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/;

type Step = { text?: string; node?: Inline | 'strong'; end: number };

/** A code span or a link starting at `i`, when one does. */
function spanAt(s: string, i: number): Step | undefined {
  const close = s[i] === '`' ? s.indexOf('`', i + 1) : -1;
  if (close > i) return { node: { code: s.slice(i + 1, close) }, end: close + 1 };
  const link = s[i] === '[' ? LINK.exec(s.slice(i)) : null;
  return link ? { node: { text: link[1] ?? '', link: link[2] ?? '' }, end: i + link[0].length } : undefined;
}

/** One step of inline text: an escaped or plain character, a code span, a bold mark or a link. */
function tokenAt(s: string, i: number): Step {
  if (s[i] === '\\' && i + 1 < s.length) return { text: s[i + 1] ?? '', end: i + 2 };
  if (s.startsWith('**', i)) return { node: 'strong', end: i + 2 };
  return spanAt(s, i) ?? { text: s[i] ?? '', end: i + 1 };
}

export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  let strong: Inline[] | null = null;
  let text = '';
  const flush = () => {
    if (text) (strong ?? out).push(text);
    text = '';
  };
  for (let i = 0; i < s.length;) {
    const step = tokenAt(s, i);
    i = step.end;
    if (step.text !== undefined) text += step.text;
    else if (step.node !== 'strong') {
      flush();
      (strong ?? out).push(step.node as Inline);
    } else {
      flush();
      if (strong) out.push({ strong });
      strong = strong ? null : [];
    }
  }
  flush();
  if (strong) out.push(...strong);
  return out;
}

function inlineNodes(parts: Inline[]): ReactNode[] {
  return parts.map((part, index) => {
    if (typeof part === 'string') return part;
    if ('code' in part) return <code key={index}>{part.code}</code>;
    if ('strong' in part) return <strong key={index}>{inlineNodes(part.strong)}</strong>;
    return (
      <a key={index} href={part.link} target="_blank" rel="noreferrer">
        {part.text}
      </a>
    );
  });
}

const inline = (s: string) => inlineNodes(parseInline(s));

/** A line inside the current list item: a quote line, or a note under the item's head. */
function addToItem(item: Item, line: string): void {
  if (line === '  >' || line.startsWith('  > ')) item.quote.push(line.slice(4));
  else item.notes.push(line.trim());
}

export function parseReport(markdown: string): Block[] {
  const blocks: Block[] = [];
  let list: Item[] | null = null;
  for (const line of markdown.split('\n')) {
    const item = list?.at(-1);
    if (line.startsWith('- ')) {
      if (!list) blocks.push({ kind: 'list', items: (list = []) });
      list.push({ head: line.slice(2), notes: [], quote: [] });
    } else if (line.startsWith('  ') && item) addToItem(item, line);
    else if (line.trim() !== '') {
      list = null;
      if (line.startsWith('### ')) blocks.push({ kind: 'h3', text: line.slice(4) });
      else if (line.startsWith('## ')) blocks.push({ kind: 'h2', text: line.slice(3) });
      else blocks.push({ kind: 'p', text: line });
    }
  }
  return blocks;
}

/** A quote with text kept plain says so: a code span or an escaped image in it. */
const plainKept = (quote: string[]) => quote.some((line) => line.includes('`') || line.includes('\\!\\['));

function ReportItem({ item }: { item: Item }) {
  return (
    <li>
      <p>{inline(item.head)}</p>
      {item.notes.map((note, i) => (
        <p key={i} className="ex-warn-line">
          {inline(note)}
        </p>
      ))}
      {item.quote.length > 0 && (
        <blockquote>
          {item.quote.map((line, i) => (
            <span key={i} className="md-line">
              {inline(line)}
            </span>
          ))}
          {plainKept(item.quote) && <span className="ex-flag-note">Mention, link or image kept as plain text</span>}
        </blockquote>
      )}
    </li>
  );
}

/** The report's headings sit under the dialog's own (the dialog h2, Preview h3). */
export function RenderedReport({ markdown }: { markdown: string }) {
  return (
    <div className="ex-md">
      {parseReport(markdown).map((block, i) => {
        if (block.kind === 'list')
          return (
            <ul key={i}>
              {block.items.map((item, j) => (
                <ReportItem key={j} item={item} />
              ))}
            </ul>
          );
        if (block.kind === 'h2') return <h4 key={i}>{inline(block.text)}</h4>;
        if (block.kind === 'h3') return <h5 key={i}>{inline(block.text)}</h5>;
        return <p key={i}>{inline(block.text)}</p>;
      })}
    </div>
  );
}
