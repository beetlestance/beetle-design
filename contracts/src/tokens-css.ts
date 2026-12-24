/* A design's tokens as CSS custom properties: `color.bg` is `--color-bg`, one block for every skin and
   one for each. The live frame draws with it and a handoff carries it, so both hold the same values. */

export interface TokenSets {
  all: Readonly<Record<string, string>>;
  skins: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

export function tokensCss({ all, skins }: TokenSets): string {
  const block = (selector: string, set: Readonly<Record<string, string>>) => {
    const lines = Object.entries(set).map(([name, value]) => `  --${name.replaceAll('.', '-')}: ${value};\n`);
    return `${selector} {\n${lines.join('')}}\n`;
  };
  return (
    block(':root', all) +
    Object.entries(skins)
      .map(([skin, set]) => block(`[data-skin='${skin}']`, set))
      .join('')
  );
}
