/* Whose request it is, behind proxies the operator trusts (docs/system/security.md). */
import { isIP, type BlockList } from 'node:net';

const trusts = (trusted: BlockList, address: string) => {
  const version = isIP(address);
  return version !== 0 && trusted.check(address, version === 4 ? 'ipv4' : 'ipv6');
};

/** The nearest address that is not a trusted proxy. Each proxy appends the address it was called
    from to `X-Forwarded-For`, so the header is read from the right and only while the address
    reached so far is trusted: what a visitor wrote themselves is left of their own address and is
    never reached. `peer` is who called the web service. An entry that is not an IP address ends
    the reading at the proxy that sent it. */
export function forwardedClient(peer: string, header: string | undefined, trusted: BlockList): string {
  const hops = header?.split(',') ?? [];
  let address = peer;
  while (trusts(trusted, address)) {
    const next = hops.pop()?.trim();
    if (!next || !isIP(next) || next.includes('%')) break;
    address = next;
  }
  return address;
}
