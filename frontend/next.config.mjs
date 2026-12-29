export default {
  experimental: { proxyClientMaxBodySize: "82mb" },
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(self), geolocation=(), microphone=(self)",
          },
        ],
      },
    ];
  },
  async rewrites() {
    if (process.env.VERCEL) return [];
    return [
      {
        source: "/api/v1/:path*",
        destination: "http://127.0.0.1:8110/api/v1/:path*",
      },
    ];
  },
};
