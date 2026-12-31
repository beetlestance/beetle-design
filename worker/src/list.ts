/* What Checks lists for a version, for a request that may draw nothing (web's listing.ts): the page
   says which results it is made of, the backend hands over those that are kept, and the page puts
   the list together. */
import { checkDesignResults, type DesignResults } from '@beetle-design/contracts';
import type { Channel } from '@beetle-design/contracts/render';
import { sizedDesign, sourceOf, type Driver } from '../../web/renderer.js';
import { version } from './preview.js';
import type { Session } from './surface.js';

/** Names asked of the backend, and results handed to the page, at once. */
const AT_ONCE = 200;

type Item = DesignResults['results'][number];
type Said = Parameters<typeof Driver.listChecks>[0] & { largestText?: Parameters<typeof sizedDesign>[1] };

async function lookUp(wire: Channel, names: string[]) {
  const found: Item[][] = [];
  for (let from = 0; from < names.length; from += AT_ONCE) {
    await wire.send({ names: names.slice(from, from + AT_ONCE) });
    const results = checkDesignResults({ results: await wire.read() });
    if (!results.ok) throw new Error('Invalid kept results');
    found.push(results.value.results);
  }
  return found;
}

export async function list(wire: Channel, open: () => Promise<Session>, job: unknown[]) {
  const [, id, said, project, direction] = job;
  const { largestText, ...rest } = said as Said;
  const read = await version(wire, JSON.stringify([project, id, direction]));
  const data = sizedDesign(read, largestText);
  // Structure findings name a file and a line, read from the files themselves.
  const files = [...(sourceOf(read) ?? [])];
  const session = await open();
  // The page is let go of while the backend looks the names up.
  const names = await session.exclusive(async () => {
    await session.browser.inspect('select', data);
    return session.browser.inspect('keptNames');
  });
  const kept = await lookUp(wire, names);
  const answer = await session.exclusive(async () => {
    await session.browser.inspect('select', data);
    await session.browser.inspect('sources', files);
    await session.browser.inspect('forget');
    for (const results of kept) await session.browser.inspect('keep', results);
    for (const { id } of data.screens) await session.browser.inspect('countFields', id);
    return session.browser.inspect('listChecks', rest);
  });
  await wire.send({ list: answer });
}
