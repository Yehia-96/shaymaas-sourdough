import type { NextConfig } from "next";

const config: NextConfig = {
  // Emits a self-contained server bundle with only the node_modules it
  // actually traced, which is what the Docker image runs. Without this the
  // image has to carry the whole dependency tree.
  output: "standalone",

  images: {
    // Photography is served from /public, and photos uploaded in the admin
    // from /media/<id> (stored in Postgres). Widths match the design: 200px
    // cards, 440px hero, 520px product main, 72px order-line thumbs.
    formats: ["image/avif", "image/webp"],
    deviceSizes: [360, 480, 640, 828, 1080, 1280, 1600],
    imageSizes: [72, 96, 128, 200, 256, 384, 440, 520],
  },
  // Catches links to routes that don't exist at build time — worth keeping on
  // while the remaining screens get filled in.
  typedRoutes: true,

  experimental: {
    // Next.js reads the whole request for any page or route the middleware
    // covers (the admin) before running it, keeping up to this much in
    // memory, whoever sent it. Nothing in the admin sends more than a few KB:
    // photos go to /api/product-photos, which the middleware doesn't cover.
    middlewareClientMaxBodySize: "1mb",
  },
  // Server Actions keep Next's 1 MB request limit too, for the same reason:
  // it applies to every page on the site.
};

export default config;
