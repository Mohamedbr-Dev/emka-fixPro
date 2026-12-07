import type { NextConfig } from 'next';

// Where there is no nginx (Vercel), the web app itself forwards /django to the
// API, so that the browser still talks to one origin and keeps its cookies.
const apiOrigin = process.env.API_ORIGIN?.replace(/\/$/, '');

const nextConfig: NextConfig = {
  output: process.env.VERCEL ? undefined : 'standalone',
  devIndicators: false,
  poweredByHeader: false,
  // The API's addresses end with a slash.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return apiOrigin
      ? [
          { source: '/django/:path*/', destination: `${apiOrigin}/:path*/` },
          { source: '/django/:path*', destination: `${apiOrigin}/:path*` },
        ]
      : [];
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
