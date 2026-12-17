import { checkBundleManifest as check } from '@beetle-design/contracts';
const sha = 'a'.repeat(64);

function shot(file: string, width = 1440) {
  return {
    id: 's1',
    case: 'overview',
    variant: '',
    skin: 'scarab',
    viewport: 'desktop',
    file,
    width,
    height: 900,
    sha256: sha,
  };
}

function manifest(overrides: Record<string, unknown> = {}): unknown {
  return {
    version: 1,
    product: { name: 'Sample', revision: 'r1', generatedAt: '2026-12-13T10:00:00Z', generator: 'test' },
    skins: [{ id: 'scarab', label: 'Scarab' }],
    viewports: [{ id: 'desktop', label: 'Desktop', width: 1440 }],
    cases: [{ id: 'overview', section: 'Home', title: 'Overview', status: 'captured', expectedViewports: ['desktop'] }],
    shots: [shot('shots/scarab/overview.png')],
    scans: [],
    findings: [],
    boards: [],
    ...overrides,
  };
}

describe('bundle manifest schema', () => {
  it('accepts a minimal valid bundle', () => {
    expect(check(manifest())).toMatchObject({ ok: true });
  });

  it.each(['/etc/passwd', '../outside.png', 'shots/../../x.png', 'shots//x.png', './x.png', 'shots\\x.png', ''])(
    'refuses the path %j, which could leave the bundle folder',
    (file) => {
      expect(check(manifest({ shots: [shot(file)] })).ok).toBe(false);
    },
  );

  it('refuses images wider than 16,384 px and unknown fields', () => {
    expect(check(manifest({ shots: [shot('a.png', 16385)] })).ok).toBe(false);
    expect(check(manifest({ extra: true })).ok).toBe(false);
  });

  it("takes a failed comparison's evidence and a finding's snippet and unmeasured reason", () => {
    const evidence = { actual: 'shots/a.actual.png', diff: 'shots/a.diff.png' };
    const finding = { shot: 's1', tool: 'axe-core', rule: 'label', impact: 'critical', message: 'No label' };
    const full = { ...finding, snippet: '<input>', unmeasured: 'The scan has no rectangle for this node.' };
    expect(check(manifest({ shots: [{ ...shot('a.png'), evidence }], findings: [full] })).ok).toBe(true);
    expect(check(manifest({ shots: [{ ...shot('a.png'), evidence: {} }] })).ok).toBe(false);
    expect(check(manifest({ shots: [{ ...shot('a.png'), evidence: { actual: '../x.png' } }] })).ok).toBe(false);
    expect(check(manifest({ findings: [{ ...finding, snippet: 'x'.repeat(2001) }] })).ok).toBe(false);
  });

  it('names each place a manifest is wrong', () => {
    const result = check(manifest({ product: { name: '', revision: 'r1', generatedAt: 'yesterday', generator: 'x' } }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.startsWith('/product/name'))).toBe(true);
    expect(result.errors.some((e) => e.startsWith('/product/generatedAt'))).toBe(true);
  });
});
