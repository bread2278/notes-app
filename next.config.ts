import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// The browser talks to Supabase directly only for auth (sign out, starting
// GitHub sign-in). Allow exactly this project's URL; fall back to any
// *.supabase.co project if the variable isn't set at build time.
const supabaseOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin;
  } catch {
    return "https://*.supabase.co";
  }
})();

// Content Security Policy (the "without nonces" setup from the Next.js docs).
// A nonce-based policy would force every page to render dynamically and lose
// Partial Prerendering, so inline scripts/styles are allowed; nothing in the
// app renders raw HTML (see the XSS audit), and everything else is locked down.
//
// Not listed, on purpose: Upstash and api.weatherapi.com are only called from
// the server, and CSP only governs the browser. GitHub sign-in is a full-page
// redirect (Supabase -> github.com -> /auth/callback), which CSP doesn't block.
const csp = [
  "default-src 'self'",
  // 'unsafe-eval' only in dev: React uses eval for better error stacks there.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Weather icons come from WeatherAPI's CDN.
  "img-src 'self' data: blob: https://cdn.weatherapi.com",
  "font-src 'self'",
  `connect-src 'self' ${supabaseOrigin}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // HSTS: browsers only honour it over HTTPS, so it's ignored on http://localhost.
  // 2 years + subdomains. Add "; preload" only once you're sure every subdomain
  // will always be HTTPS (preload is hard to undo).
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // Small, standard extras.
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  /* config options here */
  // Don't advertise the framework ("X-Powered-By: Next.js").
  poweredByHeader: false,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  logging: {
    // Dev-only Next.js logging. Server Function logging prints every action's
    // arguments (passwords, emails, note text), so it's off.
    serverFunctions: false,
    incomingRequests: {
      // The OAuth callback URL carries a one-time sign-in code (?code=...).
      ignore: [/^\/auth\/callback/],
    },
    // Leave `fetches` unset: setting it turns on fetch logging, and fetch URLs
    // here include the WeatherAPI key and Supabase/Upstash query details.
  },
  cacheComponents: true,
  partialPrefetching: true,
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
