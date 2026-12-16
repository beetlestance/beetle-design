/* A session's browser in a few words ("Firefox on macOS"), read from its User-Agent header when the
   session starts. Only the summary is stored, never the header. The parser is small and bounded:
   it reads at most the first 512 characters and knows a fixed list of browsers and systems. */

const maxRead = 512;

/** Browsers in the order to test them: Edge, Opera and Samsung say Chrome too; Chrome says Safari. */
const browsers: readonly (readonly [RegExp, string])[] = [
  [/\bEdg(e|A|iOS)?\//, 'Edge'],
  [/\b(OPR|Opera)\//, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\bVivaldi\//, 'Vivaldi'],
  [/\b(Firefox|FxiOS)\//, 'Firefox'],
  [/\b(Chrome|CriOS|Chromium)\//, 'Chrome'],
  [/\bVersion\/[\d.]+.*\bSafari\//, 'Safari'],
  [/\bcurl\//, 'curl'],
];

/** Systems in the order to test them: Android says Linux, iOS says Mac OS X. */
const systems: readonly (readonly [RegExp, string])[] = [
  [/\b(iPhone|iPad|iPod)\b/, 'iOS'],
  [/\bAndroid\b/, 'Android'],
  [/\bCrOS\b/, 'ChromeOS'],
  [/\bWindows\b/, 'Windows'],
  [/\bMac OS X\b|\bMacintosh\b/, 'macOS'],
  [/\bLinux\b/, 'Linux'],
];

const first = (text: string, table: readonly (readonly [RegExp, string])[]) =>
  table.find(([pattern]) => pattern.test(text))?.[1];

/** "Firefox on macOS", "Firefox", "A browser on Linux", or "A browser" when nothing is known. */
export function browserSummary(userAgent: string | undefined): string {
  const text = (userAgent ?? '').slice(0, maxRead);
  const browser = first(text, browsers);
  const system = first(text, systems);
  if (browser && system) return `${browser} on ${system}`;
  if (browser) return browser;
  return system ? `A browser on ${system}` : 'A browser';
}
