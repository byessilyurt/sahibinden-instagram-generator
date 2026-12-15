import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep Remotion out of the server bundle; it spawns Chromium at runtime.
  serverExternalPackages: [
    '@remotion/renderer',
    '@remotion/bundler',
    'remotion',
  ],
  experimental: {
    // Hostinger's build sandbox blocks loopback TCP, which the default
    // child-process loader runtime needs.
    turbopackPluginRuntimeStrategy: 'workerThreads',
  },
};

export default nextConfig;
