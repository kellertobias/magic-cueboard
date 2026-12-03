/** @type {import('next').NextConfig} */
module.exports = {
  poweredByHeader: false,
  reactStrictMode: false,
  typescript: {
    tsconfigPath: "./tsconfig.json",
  },
  async rewrites() {
    return [
      {
        source: "/ws",
        destination: `http://127.0.0.1:${Number(process.env.WS_PORT || 3001)}`,
      },
    ];
  },
};
