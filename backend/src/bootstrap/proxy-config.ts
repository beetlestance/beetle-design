/* The proxies in front of the web service whose `X-Forwarded-For` is believed. Unset or empty:
   none. A bad value stops startup with the setting's name. */
import { BlockList, isIP } from 'node:net';

const name = 'BEETLE_DESIGN_TRUSTED_PROXIES';
/** An address, and optionally a prefix length. */
const entryPattern = /^([^/%\s]+)(?:\/(\d{1,3}))?$/;

function add(list: BlockList, entry: string): void {
  const [, address = '', bits] = entryPattern.exec(entry) ?? [];
  const version = isIP(address);
  const most = version === 4 ? 32 : 128;
  const prefix = bits === undefined ? most : Number(bits);
  // A prefix of 0 is every address: any visitor could then choose their own.
  if (!version || prefix < 1 || prefix > most)
    throw new Error(
      `${name} must be IP addresses or ranges separated by commas, such as 192.0.2.10,198.51.100.0/24 ` +
        `(a prefix of 0 is refused), got "${entry.slice(0, 60)}"`,
    );
  list.addSubnet(address, prefix, version === 4 ? 'ipv4' : 'ipv6');
}

/** The config's `trustedProxies` field: present only when the setting is. */
export function proxyField(env: NodeJS.ProcessEnv): { trustedProxies?: BlockList } {
  const value = env[name]?.trim();
  if (!value) return {};
  const trustedProxies = new BlockList();
  for (const entry of value.split(',')) add(trustedProxies, entry.trim());
  return { trustedProxies };
}
