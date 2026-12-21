import type { NextConfig } from 'next';

const backendUrl = process.env.BACKEND_INTERNAL_URL || 'http://localhost:5000';

const nextConfig: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
