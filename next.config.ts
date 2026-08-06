import type { NextConfig } from "next";

const config: NextConfig = {
  // Emits a self-contained server bundle with only the node_modules it
  // actually traced, which is what the Docker image runs. Without this the
  // image has to carry the whole dependency tree.
  output: "standalone",

  images: {
    // Photography is served from /public. Widths match the design: 200px cards,
    // 440px hero, 520px product main, 72px order-line thumbs.
    formats: ["image/avif", "image/webp"],
    deviceSizes: [360, 480, 640, 828, 1080, 1280, 1600],
    imageSizes: [72, 96, 128, 200, 256, 384, 440, 520],
  },
  // Catches links to routes that don't exist at build time — worth keeping on
  // while the remaining screens get filled in.
  typedRoutes: true,
};

export default config;
