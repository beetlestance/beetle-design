import * as oidc from 'openid-client';

export interface OidcSettings {
  issuer: URL;
  clientId: string;
  clientSecret: string;
  ownerEmail: string;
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
}

export interface OidcClient {
  authorize(callback: URL, checks: LoginChecks): Promise<URL>;
  identify(callback: URL, checks: LoginChecks): Promise<Identity>;
}

export function oidcClient(settings: OidcSettings): OidcClient {
  let configuration: Promise<oidc.Configuration> | undefined;
  const discover = () =>
    (configuration ??= oidc
      .discovery(settings.issuer, settings.clientId, settings.clientSecret, undefined, {
        timeout: 8,
        execute: [oidc.enableNonRepudiationChecks],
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
        scope: 'openid email',
        response_type: 'code',
        state: checks.state,
        nonce: checks.nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(checks.verifier),
        code_challenge_method: 'S256',
      });
    },
    async identify(callback, checks) {
      const tokens = await oidc.authorizationCodeGrant(await discover(), callback, {
        expectedState: checks.state,
        expectedNonce: checks.nonce,
        pkceCodeVerifier: checks.verifier,
        idTokenExpected: true,
      });
      const claims = tokens.claims();
      if (!claims?.sub) throw new Error('missing OIDC subject');
      return claims;
    },
  };
}
