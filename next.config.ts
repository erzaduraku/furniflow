import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Step 3 used to have two more screens.
  redirects: async () =>
    ["gatshme", "pershtate"].map((slug) => ({ source: `/projects/:id/kitchen/:roomId/${slug}`, destination: "/projects/:id/kitchen/:roomId/kuzhina", permanent: false })),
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
