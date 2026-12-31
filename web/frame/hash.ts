/** The existing pair of cyrb53 fingerprints, fed in chunks so comparison
    does not retain a whole page of computed styles and image data. */
export function fingerprint() {
  let a = 0xdeadbeef ^ 1,
    b = 0x41c6ce57 ^ 1,
    c = 0xdeadbeef ^ 2,
    d = 0x41c6ce57 ^ 2;
  function append(text: string) {
    // Locals: a variable the closures share is stored anew, boxed, for every character.
    let w = a,
      x = b,
      y = c,
      z = d;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      w = Math.imul(w ^ code, 2654435761);
      x = Math.imul(x ^ code, 1597334677);
      y = Math.imul(y ^ code, 2654435761);
      z = Math.imul(z ^ code, 1597334677);
    }
    a = w;
    b = x;
    c = y;
    d = z;
  }
  function finish(x: number, y: number) {
    x = Math.imul(x ^ (x >>> 16), 2246822507) ^ Math.imul(y ^ (y >>> 13), 3266489909);
    y = Math.imul(y ^ (y >>> 16), 2246822507) ^ Math.imul(x ^ (x >>> 13), 3266489909);
    return (4294967296 * (2097151 & y) + (x >>> 0)).toString(16).padStart(14, '0');
  }
  return { append, value: () => finish(a, b) + finish(c, d) };
}

export function hashOf(text: string) {
  const hash = fingerprint();
  hash.append(text);
  return hash.value();
}
