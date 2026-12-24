/* A browser in a few words, read from its User-Agent: "Firefox on macOS" for a session, "Firefox 144 on
   macOS" where what was drawn matters. The parser is small and bounded: it reads at most the first
   512 characters and knows a fixed list of browsers and systems. */

const maxRead = 512;

/** Browsers in the order to test them, each with its major version: Edge, Opera and Samsung say Chrome
    too; Chrome says Safari. */
const browsers: readonly (readonly [RegExp, string])[] = [
  [/\bEdg(?:e|A|iOS)?\/(\d{1,4})/, 'Edge'],
  [/\b(?:OPR|Opera)\/(\d{1,4})/, 'Opera'],
  [/\bSamsungBrowser\/(\d{1,4})/, 'Samsung Internet'],
  [/\bVivaldi\/(\d{1,4})/, 'Vivaldi'],
  [/\b(?:Firefox|FxiOS)\/(\d{1,4})/, 'Firefox'],
  [/\b(?:Chrome|HeadlessChrome|CriOS|Chromium)\/(\d{1,4})/, 'Chrome'],
  [/\bVersion\/(\d{1,4})[\d.]*.*\bSafari\//, 'Safari'],
  [/\bcurl\/(\d{1,4})/, 'curl'],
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

function named(userAgent: string | undefined, withVersion: boolean): string {
  const text = (userAgent ?? '').slice(0, maxRead);
  const system = systems.find(([pattern]) => pattern.test(text))?.[1];
  const on = system ? ` on ${system}` : '';
  for (const [pattern, browser] of browsers) {
    const version = pattern.exec(text)?.[1];
    if (version) return `${browser}${withVersion ? ` ${version}` : ''}${on}`;
  }
  return `A browser${on}`;
}

/** "Firefox on macOS", "Firefox", "A browser on Linux", or "A browser" when nothing is known. */
export const browserSummary = (userAgent: string | undefined) => named(userAgent, false);

/** The same with the browser's major version: "Firefox 144 on macOS". */
export const browserVersion = (userAgent: string | undefined) => named(userAgent, true);
