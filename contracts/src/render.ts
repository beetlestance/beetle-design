/** Private, lockstep protocol. One version pair per connection. */
import type { Socket } from 'node:net';
import { once } from 'node:events';
export function channel(socket: Socket) {
  socket.setTimeout(90000, () => socket.destroy());
  socket.on('error', () => socket.destroy());
  async function* lines() {
    let data = '';
    socket.setEncoding('utf8');
    for await (const part of socket) {
      data += part;
      if (data.length > 32 * 1024 * 1024) throw new Error('Oversize renderer message');
      let end;
      while ((end = data.indexOf('\n')) >= 0) {
        const line = data.slice(0, end);
        data = data.slice(end + 1);
        yield JSON.parse(line) as unknown;
      }
    }
  }
  const stream = lines();
  return {
    async send(value: unknown) {
      const body = JSON.stringify(value);
      if (body.length > 31 * 1024 * 1024 || socket.destroyed) throw new Error('Cannot send renderer message');
      if (!socket.write(body + '\n')) await once(socket, 'drain');
    },
    async read() {
      const line = await stream.next();
      if (line.done) throw new Error('Renderer disconnected');
      return line.value;
    },
  };
}
export type Channel = ReturnType<typeof channel>;
