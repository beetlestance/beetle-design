import { createHash } from 'node:crypto';
import { checkBundleManifest } from '@beetle-design/contracts';
import { matrixBundle } from '../acceptance/matrix-bundle.js';

describe('acceptance Matrix bundle', () => {
  it('is a valid 20,000-shot manifest whose images all differ, the same on every run', () => {
    const { manifest, files } = matrixBundle();
    const checked = checkBundleManifest(manifest);
    if (!checked.ok) throw new Error(checked.errors.join('\n'));
    const shots = checked.value.shots;
    expect(shots).toHaveLength(20_000);
    expect(new Set(shots.map((s) => s.sha256)).size).toBe(20_000);
    expect(checked.value.findings).toHaveLength(1_000);
    expect(checked.value.scans).toHaveLength(10_000);
    const first = shots[0];
    expect(
      first &&
        createHash('sha256')
          .update(files.get(first.file) ?? '')
          .digest('hex'),
    ).toBe(first?.sha256);
    expect(matrixBundle().manifest).toEqual(manifest);
  });
});
