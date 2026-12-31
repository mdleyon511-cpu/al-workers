/** @type {import('next').NextConfig} */
const privateRoutes = [
  '/login/:path*', '/signup/:path*', '/forgot-password/:path*', '/reset-password/:path*',
  '/auth/:path*', '/admin/:path*', '/dashboard/:path*', '/profile/:path*',
  '/wallet/:path*', '/withdraw/:path*', '/add-fund/:path*', '/my-task/:path*',
  '/post-task/:path*', '/find-task/:path*', '/support/:path*', '/advertiser/:path*',
  '/referral/:path*'
];

const nextConfig = {
  images: { remotePatterns: [{ protocol: 'https', hostname: '**' }] },
  async headers() {
    return privateRoutes.map((source) => ({
      source,
      headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }]
    }));
  }
};

export default nextConfig;
