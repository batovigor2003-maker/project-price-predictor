export default {
  async headers() {
    return ['/api/:path*', '/health', '/forecast/:path*', '/search/:path*'].map((source) => ({
      source,
      headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
    }));
  },
};
