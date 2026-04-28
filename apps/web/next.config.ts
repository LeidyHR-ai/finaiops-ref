import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  experimental: { serverActions: { bodySizeLimit: '2mb' } },
  poweredByHeader: false,
  serverExternalPackages: ['mssql', 'tedious', 'pg'],
};

export default nextConfig;
