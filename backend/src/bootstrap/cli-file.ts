/* The beetle-design command as `tools/build-cli.ts` made it, read once at startup, with the address
   programs reach this installation at written into its one place. */
import { readFile } from 'node:fs/promises';

const place = '__BEETLE_DESIGN_SERVER__';

export async function readCli(file: string, origin: string): Promise<string> {
  const text = await readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => {
    throw new Error(`The command could not be read (${error.code}): ${file}. \`npm run build:cli\` makes it.`);
  });
  const parts = text.split(place);
  if (parts.length !== 2) throw new Error(`The command has no place for this installation's address: ${file}`);
  return parts.join(origin);
}
