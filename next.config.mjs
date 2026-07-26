/** @type {import('next').NextConfig} */
const nextConfig = {
  // Tắt vì Mapbox GL không chịu được React Strict Mode double-mount
  // (dev mode mount → unmount → mount lại tức thì làm map bị hỏng).
  reactStrictMode: false,
};
export default nextConfig;
