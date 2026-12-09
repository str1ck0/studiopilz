import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.sanity.io',
      },
    ],
  },
  // The Mushi Club game (public/mushi-club, built by the mushi-club repo's tools/build_web.py)
  async rewrites() {
    return [{ source: "/mushi-club", destination: "/mushi-club/index.html" }];
  },
};

export default nextConfig;
