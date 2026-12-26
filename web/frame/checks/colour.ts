/* A computed colour, in any notation the browser keeps (rgb, oklch, color()), as `#rrggbb`, with
   two more digits when it is see-through; null when it paints nothing. */
const found = new Map<string, string | null>();
let paper: CanvasRenderingContext2D | null | undefined;

const pair = (n: number) => Math.round(n).toString(16).padStart(2, '0');

const hex = (red: number, green: number, blue: number, alpha: number) =>
  alpha <= 0 ? null : `#${pair(red)}${pair(green)}${pair(blue)}${alpha < 1 ? pair(alpha * 255) : ''}`;

/** The browser's own conversion, for what is not written as red, green and blue. */
function painted(colour: string): string | null {
  paper ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!paper) return null;
  paper.clearRect(0, 0, 1, 1);
  paper.fillStyle = colour;
  paper.fillRect(0, 0, 1, 1);
  const [red = 0, green = 0, blue = 0, alpha = 0] = paper.getImageData(0, 0, 1, 1).data;
  return hex(red, green, blue, alpha / 255);
}

export function colourOf(colour: string): string | null {
  let out = found.get(colour);
  if (out === undefined) {
    const parts = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(colour);
    const [, red, green, blue, alpha = '1'] = parts ?? [];
    out = parts ? hex(Number(red), Number(green), Number(blue), Number(alpha)) : painted(colour);
    found.set(colour, out);
  }
  return out;
}
