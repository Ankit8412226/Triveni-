import type { NextConfig } from 'next';

const api = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '');
if (!api) throw new Error('Set NEXT_PUBLIC_API_URL to the backend address, e.g. https://api.example.com');

const config: NextConfig = {
  transpilePackages: ['@apna-mart/api-client', '@apna-mart/shared-types', '@apna-mart/shared-utils', '@apna-mart/validation'],
  poweredByHeader: false,
  // Same-origin proxying lets the session cookies be SameSite=Strict, and keeps them working in Safari.
  rewrites: async () => [{ source: '/api/v1/:path*', destination: `${api}/api/v1/:path*` }],
  headers: async () => [{
    source: '/:path*',
    headers: [
      { key: 'X-Frame-Options', value: 'DENY' }, { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'same-origin' }, { key: 'X-Robots-Tag', value: 'noindex' },
    ],
  }],
};
export default config;
