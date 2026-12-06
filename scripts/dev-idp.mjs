// DEVELOPMENT-ONLY OpenID Connect provider for local work and end-to-end tests.
// It accepts any username (oidc-provider's built-in dev login screen) and is never deployed.
// Production uses a real identity provider configured through OIDC_ISSUER (docs/IDENTITY.md).
import Provider from "oidc-provider";

if (process.env.NODE_ENV === "production") {
  console.error("dev-idp refuses to run with NODE_ENV=production");
  process.exit(1);
}

const PORT = Number(process.env.DEV_IDP_PORT ?? 4400);
const PORTAL = process.env.DEV_IDP_PORTAL_ORIGIN ?? "http://localhost:3000";
const issuer = `http://localhost:${PORT}`;

const emailFor = (id) => (id.includes("@") ? id.toLowerCase() : `${id.toLowerCase()}@dev.rworld.test`);

const provider = new Provider(issuer, {
  clients: [
    {
      client_id: "rworld-portal",
      client_secret: "dev-only-secret-not-for-production",
      redirect_uris: [`${PORTAL}/auth/callback`],
      post_logout_redirect_uris: [`${PORTAL}/`],
      grant_types: ["authorization_code"],
      response_types: ["code"],
      token_endpoint_auth_method: "client_secret_basic",
    },
  ],
  pkce: { required: () => true },
  claims: { openid: ["sub"], email: ["email", "email_verified"], profile: ["name"] },
  features: { devInteractions: { enabled: true } },
  cookies: { keys: ["dev-only-cookie-key-not-for-production"] },
  async findAccount(_ctx, id) {
    return {
      accountId: id,
      async claims() {
        // A login containing "unverified" stands for an account whose e-mail is not confirmed yet.
        return { sub: id, email: emailFor(id), email_verified: !id.includes("unverified"), name: id.split("@")[0] };
      },
    };
  },
});
provider.proxy = false;

provider.listen(PORT, () => {
  console.log(`[dev-idp] DEVELOPMENT ONLY · issuer ${issuer} · client rworld-portal → ${PORTAL}/auth/callback`);
});
