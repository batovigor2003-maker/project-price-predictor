export default {
  async headers() {
    const restricted = ['/api/:path*', '/health', '/forecast/:path*', '/search/:path*'].map(
      (source) => ({
        source,
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      }),
    );
    return [
      ...restricted,
      { source: '/privacy', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
    ];
  },
};
