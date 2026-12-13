/* A large revision for Matrix tests. */
export const hex = (n: number) => n.toString(16).padStart(64, '0');
const SKINS = ['scarab', 'darkroom'];
const VIEWPORTS = [
  { id: 'desktop', label: 'Desktop', width: 1440 },
  { id: 'laptop', label: 'Laptop', width: 1280 },
  { id: 'tablet', label: 'Tablet', width: 820 },
  { id: 'phone', label: 'Phone', width: 390 },
];

/** A revision with `cases` cases in 10 sections, each shot at every skin and viewport. The
    first case has a finding and its first shot is the only one scanned; the last case is missing
    its Darkroom Phone shot. `extra` adds a viewport that only the first few cases were shot at,
    in every skin, and no case expects. */
export function revisionOf(cases: number, extra?: { viewport: string; cases: number }) {
  const shots: { id: string; file: string; sha256: string }[] = [];
  const files: Record<string, string> = {};
  const images: Record<string, unknown> = {};
  const thumb = hex(999_999);
  const viewports = extra ? [...VIEWPORTS, { id: extra.viewport, label: 'Watch', width: 200 }] : VIEWPORTS;
  const shotTaken = (c: number, skin: string, vp: string) =>
    !(c === cases - 1 && skin === 'darkroom' && vp === 'phone') && !(vp === extra?.viewport && c >= extra.cases);
  for (let c = 0; c < cases; c++)
    for (const skin of SKINS)
      for (const vp of viewports) {
        if (!shotTaken(c, skin, vp.id)) continue;
        const n = shots.length + 1;
        const height = vp.id === 'phone' ? 844 : 900;
        const s = {
          id: `c${c}-${skin}-${vp.id}`,
          case: `c${c}`,
          variant: '',
          skin,
          viewport: vp.id,
          file: `shots/${n}.png`,
          width: vp.width,
          height,
          sha256: hex(n),
        };
        shots.push(s);
        files[s.file] = s.sha256;
        images[s.sha256] = { width: vp.width, height, thumbnail: { sha256: thumb, width: 480, height: 300 } };
      }
  const manifest = {
    version: 1,
    product: { name: 'Big app', revision: 'r1', generatedAt: '2026-12-13T05:00:00Z', generator: 'test 1' },
    skins: SKINS.map((id) => ({ id, label: id[0]?.toUpperCase() + id.slice(1) })),
    viewports,
    cases: Array.from({ length: cases }, (_, c) => ({
      id: `c${c}`,
      section: `Section ${Math.floor((c * 10) / cases)}`,
      title: `Case ${c}`,
      status: 'captured',
      expectedViewports: VIEWPORTS.map((v) => v.id),
    })),
    shots,
    scans: [{ shot: shots[0]?.id, tool: 'axe' }],
    findings: [{ shot: shots[0]?.id, tool: 'axe', rule: 'color-contrast', impact: 'serious', message: 'Low contrast' }],
    boards: [],
  };
  const summary = {
    cases,
    shots: shots.length,
    skins: 2,
    viewports: viewports.length,
    boards: 0,
    scannedShots: 1,
    findings: 1,
    missingShots: 1,
  };
  return {
    project: { id: 'big-app', name: 'Big app' },
    revision: { id: 'r'.repeat(32), label: 'r1', createdAt: '2026-12-13T05:00:00Z', summary },
    manifest,
    files,
    images,
  };
}
