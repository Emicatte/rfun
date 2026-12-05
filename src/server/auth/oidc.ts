import * as client from "openid-client";

/**
 * The portal is an OpenID Connect relying party (authorization code flow + PKCE + nonce).
 * It does not store passwords: the identity provider does. Which provider runs in production
 * is a business decision (see docs/IDENTITY.md); any standards-compliant issuer works:
 *
 *   OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET (confidential client, client_secret_basic)
 *
 * Locally, `npm run dev:idp` starts a development-only provider on :4400.
 */
export type OidcSettings = { issuer: string; clientId: string; clientSecret: string };

export function oidcSettings(env: Record<string, string | undefined> = process.env): OidcSettings | null {
  const issuer = env.OIDC_ISSUER;
  const clientId = env.OIDC_CLIENT_ID;
  const clientSecret = env.OIDC_CLIENT_SECRET;
  if (!issuer || !clientId || !clientSecret) return null;
  return { issuer, clientId, clientSecret };
}

const cache = new Map<string, Promise<client.Configuration>>();

export function getOidcConfig(settings: OidcSettings): Promise<client.Configuration> {
  const key = `${settings.issuer}|${settings.clientId}`;
  let p = cache.get(key);
  if (!p) {
    const url = new URL(settings.issuer);
    const insecureLocal =
      url.protocol === "http:" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
      process.env.NODE_ENV !== "production";
    p = client
      .discovery(url, settings.clientId, undefined, client.ClientSecretBasic(settings.clientSecret), {
        timeout: 5,
        // ID token signatures are checked against the provider's published keys (jwks_uri), on top
        // of the issuer, audience, expiry, nonce and TLS checks openid-client always makes.
        execute: insecureLocal ? [client.allowInsecureRequests, client.enableNonRepudiationChecks] : [client.enableNonRepudiationChecks],
      })
      .catch((err) => {
        cache.delete(key);
        throw err;
      });
    cache.set(key, p);
  }
  return p;
}

export { client };
