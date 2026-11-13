import type { NextConfig } from "next";

const security = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Showcase deployments load their catalog database from this build-time snapshot (see
  // SHOWCASE_SNAPSHOT in src/server/db/index.ts); it is read at run time, so trace it explicitly.
  outputFileTracingIncludes: { "/*": ["./var/showcase-db.tar.gz"], "/**/*": ["./var/showcase-db.tar.gz"] },
  images: {
    localPatterns: [{ pathname: "/media/**" }],
    formats: ["image/avif", "image/webp"],
    qualities: [70, 80],
    minimumCacheTTL: 14400,
  },
  async headers() {
    return [
      { source: "/(.*)", headers: [...security, { key: "X-Frame-Options", value: "SAMEORIGIN" }] },
      {
        // Static embedded games: their own strict CSP (no inline script), embeddable only by us.
        source: "/embed/:game/:file*",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
          },
        ],
      },
      { source: "/media/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }] },
    ];
  },
};

export default nextConfig;
