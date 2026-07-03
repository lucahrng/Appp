/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" }, // Thumbnails von YouTube/TikTok/Instagram
    ],
  },
};

module.exports = nextConfig;
