/* Beetle Lab's case lists (web/visual/CASES*.md): one line per case,
   `- [x] id — Board — note — D P T U`, under `## N. Section — specs/...` headings. */

export interface CaseLine {
  id: string;
  section: string;
  status: 'captured' | 'known-issue' | 'not-written';
  board: string;
  note: string;
  viewports: string[];
}

const statuses: Record<string, CaseLine['status']> = { x: 'captured', '!': 'known-issue', ' ': 'not-written' };
const viewportKeys: Record<string, string> = { D: 'desktop', P: 'phone', T: 'tablet', U: 'ultrawide' };

function fields(rest: string): { board: string; note: string; viewports: string[] } {
  const parts = rest.split(' — ');
  const last = parts[parts.length - 1] ?? '';
  const viewports = /^[DPTU]( [DPTU])*$/.test(last) ? last.split(' ').map((key) => viewportKeys[key] as string) : [];
  if (viewports.length) parts.pop();
  const first = parts.shift() ?? '';
  // `—` alone, or a leading `— `, means the case has no board; the remainder is note text.
  const board = first === '—' || first.startsWith('— ') || first === '' ? '' : first;
  const lead = first.startsWith('— ') ? [first.slice(2)] : [];
  return { board, note: [...lead, ...parts].join(' — ').trim(), viewports };
}

export function parseCases(text: string): CaseLine[] {
  const cases: CaseLine[] = [];
  let section = '';
  for (const line of text.split('\n')) {
    if (line.startsWith('## '))
      section = line
        .slice(3)
        .replace(/ — .*/, '')
        .replace(/^\d+\.\s*/, '')
        .trim();
    const match = /^- \[(.)\] (\S+)(?: — (.*))?$/.exec(line.trimEnd());
    const status = match && statuses[match[1] ?? ''];
    if (!match || !status) continue;
    cases.push({ id: match[2] as string, section: section || 'Cases', status, ...fields(match[3] ?? '') });
  }
  return cases;
}
