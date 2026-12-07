import type { NextConfig } from "next";

/**
 * Security headers for every response.
 * - frame-ancestors / X-Frame-Options: the app cannot be embedded in another site (clickjacking).
 * - base-uri, form-action, object-src: block common injection tricks.
 * - nosniff: browsers must not guess file types.
 * - Referrer-Policy: other sites only see our domain, never full URLs.
 * - Permissions-Policy: the app never uses camera, microphone or location.
 * HTTPS (HSTS) is already enforced by Vercel.
 */
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
