import type { NextConfig } from "next";
const config: NextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: "5mb" },
    // Pages already visited open instantly for a minute instead of loading again. Saving something
    // (a server action) or router.refresh() still clears it, so the person's own changes show at once.
    staleTimes: { dynamic: 60, static: 300 },
  },
  async headers() {
    return [
      {
        // The service worker itself must never be served from a stale cache.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};
export default config;
