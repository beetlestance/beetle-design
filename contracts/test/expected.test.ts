import { expectedSkinsOf } from '../src/index.js';

const manifest = {
  skins: [
    { id: 'darkroom', label: 'Darkroom' },
    { id: 'scarab', label: 'Scarab' },
  ],
};

describe('expected skins', () => {
  it('expects every skin unless the case names some', () => {
    expect(expectedSkinsOf(manifest, {}).map((s) => s.id)).toEqual(['darkroom', 'scarab']);
    expect(expectedSkinsOf(manifest, { expectedSkins: ['scarab'] }).map((s) => s.id)).toEqual(['scarab']);
    expect(expectedSkinsOf(manifest, { expectedSkins: [] })).toEqual([]);
  });
});
