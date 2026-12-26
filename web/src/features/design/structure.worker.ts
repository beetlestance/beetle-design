/* Static Coverage pass. Accept only a small HTML subset whose elements
   survive body parsing intact. Any construction, binding, parse recovery
   or browser-specific context falls through to the actual runtime. */
import { Tokenizer, type Token } from 'parse5';
const plain = new Set([
  'div',
  'span',
  'section',
  'article',
  'main',
  'aside',
  'header',
  'footer',
  'nav',
  'strong',
  'em',
  'small',
  'b',
  'i',
  'h1',
  'h2',
  'h3',
  'p',
  'ul',
  'ol',
  'li',
  'label',
  'button',
  'input',
  'br',
  'img',
]);
const single = new Set(['br', 'input', 'img']);
const allowed = (name: string, value: string) =>
  !name.startsWith('data-') || name === 'data-id' || (name === 'data-when' && value.startsWith('state:'));

function targets(html: string) {
  const stack: string[] = [];
  const ids: string[] = [];
  let safe = true;
  const reject = () => {
    safe = false;
  };
  function start({ tagName, attrs, selfClosing }: Token.TagToken) {
    if (!plain.has(tagName) || stack.length > 128 || !attrs.every((a) => allowed(a.name, a.value))) return reject();
    if (!single.has(tagName)) {
      if (selfClosing) return reject();
      stack.push(tagName);
    }
    const id = attrs.find((a) => a.name === 'data-id')?.value;
    if (id && !id.includes('.')) ids.push(id);
  }
  const skip = () => undefined;
  const parser = new Tokenizer(
    {},
    {
      onStartTag: start,
      onEndTag: ({ tagName }) => {
        if (stack.pop() !== tagName) reject();
      },
      onNullCharacter: reject,
      onParseError: reject,
      onDoctype: reject,
      onCharacter: skip,
      onWhitespaceCharacter: skip,
      onComment: skip,
      onEof: skip,
    },
  );
  for (let i = 0; safe && i < html.length; i += 8192) parser.write(html.slice(i, i + 8192), i + 8192 >= html.length);
  return safe && !stack.length ? ids : null;
}
self.onmessage = ({ data }: MessageEvent<string>) => self.postMessage(targets(data));
