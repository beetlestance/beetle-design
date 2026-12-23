/** Verifying a client-credentials access token against the configured issuer's keys. */

export interface MachineClaims {
  subject: string;
  /** `azp` and `client_id`, those the token has. */
  clients: string[];
}

export type MachineVerdict =
  { ok: true; claims: MachineClaims } | { ok: false; reason: 'invalid' | 'provider_unavailable' };

export interface MachineVerifier {
  /** The issuer as configured: what accounts are registered under. */
  issuer: string;
  verify(jwt: string): Promise<MachineVerdict>;
}
