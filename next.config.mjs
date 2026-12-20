/** @type {import('next').NextConfig} */
// B2H_DIST_DIR: build into another directory (for example to test a build while another one is being served)
const nextConfig = { reactStrictMode: true, distDir: process.env.B2H_DIST_DIR || '.next' };
export default nextConfig;
