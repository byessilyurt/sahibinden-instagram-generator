import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Hostinger's build sandbox blocks loopback TCP, which the default
    // child-process loader runtime needs.
    turbopackPluginRuntimeStrategy: 'workerThreads',
  },
};

export default nextConfig;
