/** Private, lockstep protocol. One version pair per connection. */
import type { Socket } from 'node:net';

/** A comparison or a pass over missing results that says nothing for this long is given up, by
    either end. Other requests are given up sooner. */
export const QUIET_MS = 5 * 60_000;

export function channel(socket: Socket) {
  socket.setTimeout(90000, () => socket.destroy());
  socket.on('error', () => socket.destroy());
  async function* lines() {
    let parts: string[] = [];
    let length = 0;
    socket.setEncoding('utf8');
    for await (const part of socket) {
      // A version pair spans hundreds of chunks. Only scan incoming text.
      let start = 0;
      while (start < part.length) {
        const end = part.indexOf('\n', start);
        const chunk = part.slice(start, end < 0 ? undefined : end);
        length += chunk.length;
        if (length > 32 * 1024 * 1024) throw new Error('Oversize renderer message');
        parts.push(chunk);
        if (end < 0) break;
        const line = parts.join('');
        parts = [];
        length = 0;
        start = end + 1;
        // An empty line says only that the other end is at work.
        if (line) yield JSON.parse(line) as unknown;
      }
    }
  }
  const stream = lines();
  return {
    /** Says nothing but that this end is at work, which keeps the other from giving it up. */
    beat() {
      if (!socket.destroyed) socket.write('\n');
    },
    async send(value: unknown) {
      const body = JSON.stringify(value);
      if (body.length > 31 * 1024 * 1024 || socket.destroyed) throw new Error('Cannot send renderer message');
      // A quiet timeout destroys the socket without an error. A pending drain alone would
      // never settle, blocking the next job even though this connection has closed.
      await new Promise<void>((resolve, reject) => {
        const closed = () => reject(new Error('Renderer disconnected while writing'));
        socket.once('close', closed);
        socket.write(body + '\n', (error) => {
          socket.off('close', closed);
          if (error) reject(error);
          else resolve();
        });
      });
    },
    async read() {
      const line = await stream.next();
      if (line.done) throw new Error('Renderer disconnected');
      return line.value;
    },
  };
}
export type Channel = ReturnType<typeof channel>;
