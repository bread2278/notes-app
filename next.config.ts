import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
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
