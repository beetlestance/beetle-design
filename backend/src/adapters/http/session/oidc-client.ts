import * as oidc from 'openid-client';

export interface OidcSettings {
  issuer: URL;
  backchannelOrigin?: URL;
  clientId: string;
  clientSecret: string;
  ownerEmail: string;
  /** `BEETLE_DESIGN_OIDC_API_AUDIENCE`: the audience of machines' access tokens. */
  apiAudience?: string;
  /** `BEETLE_DESIGN_OIDC_NAME`: what people see the provider called. */
  name?: string;
}

export interface LoginChecks {
  state: string;
  nonce: string;
  verifier: string;
}

export interface Identity {
  iss: string;
  sub: string;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  given_name?: unknown;
  family_name?: unknown;
  preferred_username?: unknown;
}

const nameClaims = ['name', 'given_name', 'family_name', 'preferred_username'] as const;

/** The name claims of a userinfo answer, and nothing else from it. */
function namesFrom(info: Record<string, unknown>): Partial<Identity> {
  return Object.fromEntries(nameClaims.filter((key) => info[key] !== undefined).map((key) => [key, info[key]]));
}

export interface OidcClient {
  authorize(callback: URL, checks: LoginChecks): Promise<URL>;
  /** Who signed in, and their ID token, which the provider's own sign-out asks for. */
  identify(callback: URL, checks: LoginChecks): Promise<{ identity: Identity; idToken: string | undefined }>;
  /** Where the provider's own session is ended; undefined when it has no such page. */
  signOut(idToken: string, home: URL): Promise<URL | undefined>;
}

/** Sends requests for the issuer's origin to the private one, refusing its redirects. */
export function backchannelFetch(issuer: URL, origin: URL): oidc.CustomFetch {
  return (input, options) => {
    const requested = new URL(input);
    const { body } = options;
    const init = {
      ...options,
      body: body instanceof Uint8Array ? Uint8Array.from(body) : (body ?? null),
      ...(body instanceof ReadableStream && { duplex: 'half' as const }),
    };
    if (requested.origin !== issuer.origin) return fetch(input, init);

    const destination = new URL(origin);
    destination.pathname = requested.pathname;
    destination.search = requested.search;
    return fetch(destination, { ...init, redirect: 'error' });
  };
}

export function oidcClient(settings: OidcSettings): OidcClient {
  let configuration: Promise<oidc.Configuration> | undefined;
  const discover = () =>
    (configuration ??= oidc
      .discovery(settings.issuer, settings.clientId, settings.clientSecret, undefined, {
        timeout: 8,
        execute: [oidc.enableNonRepudiationChecks],
        ...(settings.backchannelOrigin && {
          [oidc.customFetch]: backchannelFetch(settings.issuer, settings.backchannelOrigin),
        }),
      })
      .catch((error: unknown) => {
        configuration = undefined;
        throw error;
      }));

  return {
    async authorize(callback, checks) {
      const config = await discover();
      return oidc.buildAuthorizationUrl(config, {
        redirect_uri: callback.href,
        scope: 'openid email profile',
        response_type: 'code',
        state: checks.state,
        nonce: checks.nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(checks.verifier),
        code_challenge_method: 'S256',
        // Without it a provider with one account known to it signs that one in, with no choice.
        prompt: 'select_account',
      });
    },
    async identify(callback, checks) {
      const config = await discover();
      const tokens = await oidc.authorizationCodeGrant(config, callback, {
        expectedState: checks.state,
        expectedNonce: checks.nonce,
        pkceCodeVerifier: checks.verifier,
        idTokenExpected: true,
      });
      const claims = tokens.claims();
      if (!claims?.sub) throw new Error('missing OIDC subject');
      const idToken = tokens.id_token;
      if (nameClaims.some((key) => claims[key] !== undefined)) return { identity: claims, idToken };
      // No name in the ID token: ask userinfo for the name claims only. Sign-in does not depend on it.
      try {
        const info = await oidc.fetchUserInfo(config, tokens.access_token, claims.sub);
        return { identity: { ...claims, ...namesFrom(info) }, idToken };
      } catch {
        return { identity: claims, idToken };
      }
    },
    async signOut(idToken, home) {
      const config = await discover();
      if (!config.serverMetadata().end_session_endpoint) return undefined;
      return oidc.buildEndSessionUrl(config, { id_token_hint: idToken, post_logout_redirect_uri: home.href });
    },
  };
}
