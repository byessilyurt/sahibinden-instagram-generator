import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep Remotion out of the server bundle; it spawns Chromium at runtime.
  serverExternalPackages: [
    '@remotion/renderer',
    '@remotion/bundler',
    'remotion',
  ],
};

export default nextConfig;
